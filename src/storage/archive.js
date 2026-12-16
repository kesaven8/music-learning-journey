import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";
import { types } from "../theory/music.js";
import { sections } from "../theory/song-study.js";

function check(ok) {
  if (!ok) throw Error("Invalid or unsupported Cadence archive.");
}
function validateNotes(part, k) {
  check(Array.isArray(part));
  for (const x of part) {
    check(
      Number.isFinite(x.t) &&
        x.t >= 0 &&
        Number.isFinite(x.d) &&
        x.d > 0 &&
        x.d < 100000,
    );
    check(Number.isInteger(x.n) && Math.abs(x.n) < 512);
    if (k === 0)
      check(
        Object.hasOwn(types, x.q) &&
          Number.isInteger(x.i) &&
          x.i >= 0 &&
          x.i <= 4,
      );
    if (k === 2) check(x.n >= 0 && x.n < 6);
  }
}
function validate(song) {
  if (song.cueBpm != null)
    check(Number.isFinite(song.cueBpm) && song.cueBpm >= 20 && song.cueBpm <= 300);
  if (song.monitorKeys != null) check(typeof song.monitorKeys === "boolean");
  if (song.pads != null) {
    check(Array.isArray(song.pads) && song.pads.length === 8);
    const bindings = new Set();
    for (const pad of song.pads) {
      if (pad === null) continue;
      check(pad && typeof pad.name === "string" && pad.name.trim() && pad.name.length <= 64);
      validateNotes(pad.notes, 1);
      check(pad.notes[0]?.t === 0);
      pad.notes.forEach((note, i) => {
        check(!i || note.t >= pad.notes[i - 1].t);
        check(note.velocity == null || (Number.isFinite(note.velocity) &&
          note.velocity >= 0 && note.velocity <= 1));
      });
      if (pad.binding != null) {
        const { channel, note } = pad.binding;
        check(Number.isInteger(channel) && channel >= 0 && channel < 16);
        check(Number.isInteger(note) && note >= 0 && note < 128);
        const key = channel * 128 + note;
        check(!bindings.has(key));
        bindings.add(key);
      }
    }
  }
  if (song.split != null)
    check(
      Number.isInteger(song.split) && song.split >= 21 && song.split <= 108,
    );
  check(
    typeof song.name === "string" &&
      Array.isArray(song.parts) &&
      song.parts.length === 4,
  );
  check(Number.isInteger(song.bars) && song.bars > 0 && song.bars <= 100000);
  check(Number.isFinite(song.meter) && song.meter >= 0.25 && song.meter <= 64);
  check(Number.isFinite(song.bpm) && song.bpm > 0 && song.bpm <= 1000);
  check(Number.isInteger(song.key) && song.key >= 0 && song.key < 12);
  check(
    Array.isArray(song.mix) &&
      song.mix.length === 4 &&
      song.mix.every(
        (x) => Number.isFinite(x.level) && x.level >= 0 && x.level <= 100,
      ),
  );
  check(song.goals && Array.isArray(song.versions));
  if (song.youtube != null)
    check(typeof song.youtube === "string" && /^[\w-]{11}$/.test(song.youtube));
  if (song.sections != null)
    check(
      Array.isArray(song.sections) &&
        song.sections.every(
          (x) => sections.includes(x.name) && Number.isFinite(x.t) && x.t >= 0,
        ),
    );
  if (song.peaks != null)
    check(
      Array.isArray(song.peaks) &&
        Number.isFinite(song.original) &&
        song.original >= 1 &&
        song.peaks.every(Number.isFinite),
    );
  if (song.beats != null)
    check(Array.isArray(song.beats) && song.beats.every(Number.isFinite));
  song.parts.forEach(validateNotes);
}
export async function pack(songs, patterns, preferences, current, full) {
  const files = {},
    projects = [];
  for (const [i, song] of songs.entries()) {
    const { recording, ...item } = song;
    if (recording) {
      const path = "audio/" + i;
      files[path] = new Uint8Array(await recording.arrayBuffer());
      item.media = {
        name: recording.name,
        type: recording.type,
        size: recording.size,
      };
    }
    projects.push(item);
  }
  files["cadence.json"] = strToU8(
    JSON.stringify({
      version: 1,
      full,
      current,
      projects,
      patterns,
      preferences,
    }),
  );
  return zipSync(files, { level: 0 });
}
export function unpack(bytes) {
  let total = 0;
  const files = unzipSync(bytes, {
    filter(entry) {
      check(
        /^(cadence\.json|audio\/\d+)$/.test(entry.name) &&
          entry.compression === 0,
      );
      total += entry.originalSize;
      check(total <= bytes.length);
      return true;
    },
  });
  // fflate does not verify the stored ZIP checksums on extraction.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  const table = Uint32Array.from({ length: 256 }, (_, i) => {
    for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
    return i;
  });
  for (const data of Object.values(files)) {
    check(view.getUint32(offset, true) === 0x04034b50);
    let crc = -1;
    for (const byte of data) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
    check(~crc >>> 0 === view.getUint32(offset + 14, true));
    offset +=
      30 +
      view.getUint16(offset + 26, true) +
      view.getUint16(offset + 28, true) +
      data.length;
  }
  check(files["cadence.json"]);
  const archive = JSON.parse(strFromU8(files["cadence.json"]));
  const { version, projects, patterns, current, preferences, full } = archive;
  check(
    version === 1 &&
      typeof full === "boolean" &&
      Array.isArray(projects) &&
      projects.length &&
      Number.isInteger(current) &&
      projects[current],
  );
  check(
    Array.isArray(patterns) && preferences && typeof preferences === "object",
  );
  for (const x of patterns) {
    check(typeof x.name === "string");
    validateNotes(x.notes, 2);
  }
  for (const [i, song] of projects.entries()) {
    validate(song);
    delete song.id;
    for (const v of song.versions) validate(v);
    check(!song.recording);
    if (song.media) {
      const data = files["audio/" + i];
      check(
        data &&
          data.length === song.media.size &&
          typeof song.media.name === "string" &&
          song.original > 0,
      );
      song.recording = new File([data], song.media.name, {
        type: song.media.type,
      });
      delete song.media;
    }
  }
  return archive;
}
export function merge(existing, incoming, replace) {
  const result = existing.slice();
  for (const item of incoming) {
    const index = result.findIndex((x) => x.name === item.name);
    if (index < 0) result.push(item);
    else if (replace) result[index] = item;
    else {
      const base = item.name;
      let i = 2;
      do {
        item.name = base + " (" + i + ")";
        i++;
      } while (result.some((x) => x.name === item.name));
      result.push(item);
    }
  }
  return result;
}
