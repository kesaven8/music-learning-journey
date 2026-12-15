import midi from "@tonejs/midi";
import { pc, tracks, title, label } from "../theory/music.js";
import { performanceEvents, waveFile } from "../audio/audio.js";
import { deliver } from "../midi/studio.js";

const xml = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const kinds = {
  "": "major",
  m: "minor",
  7: "dominant",
  maj7: "major-seventh",
  m7: "minor-seventh",
  dim: "diminished",
  dim7: "diminished-seventh",
  m7b5: "half-diminished",
  sus2: "suspended-second",
  sus4: "suspended-fourth",
  aug: "augmented",
  6: "major-sixth",
  9: "dominant-ninth",
  m9: "minor-ninth",
  maj9: "major-ninth",
};
const lengths = [
  [24, "whole"],
  [16, "whole"],
  [12, "half"],
  [8, "half"],
  [6, "quarter"],
  [4, "quarter"],
  [3, "eighth"],
  [2, "eighth"],
  [1, "16th"],
];
function pitch(n, flat, root = false) {
  const names = flat
    ? "C Db D Eb E F Gb G Ab A Bb B"
    : "C C# D D# E F F# G G# A A# B";
  const value = names.split(" ")[pc(n)];
  const prefix = root ? "root-" : "";
  return (
    "<" +
    prefix +
    "step>" +
    value[0] +
    "</" +
    prefix +
    "step>" +
    (value.length === 2
      ? "<" + prefix + "alter>" + (flat ? -1 : 1) + "</" + prefix + "alter>"
      : "") +
    (root ? "" : "<octave>" + (Math.floor(n / 12) - 1) + "</octave>")
  );
}
export function musicXML(song) {
  const fifths = [0, -5, 2, -3, 4, -1, 6, 1, -4, 3, -2, 5][
    pc(song.key + (song.minor ? 3 : 0))
  ];
  const flat = fifths < 0;
  const ticks = Math.round(song.meter * 4);
  const grid = song.quantize === 2 ? 2 : 1;
  const round = (t) => Math.round((t * 4) / grid) * grid;
  const events = performanceEvents({
    ...song,
    mix: song.mix.map(() => ({ level: 100 })),
  })
    .filter(([, n, d, , k]) => k !== 2 && n >= 0 && n <= 127 && d > 0)
    .map(([t, n, d, , k]) => {
      const start = Math.min(ticks * song.bars - grid, round(t));
      const duration = k === 0 && song.style === 1 ? Math.min(0.5, d) : d;
      return {
        n,
        start,
        end: Math.max(start + grid, round(t + duration)),
        hand: k === 1 && (!song.performance || n >= (song.split ?? 60)) ? 1 : 2,
      };
    });
  const harmony = song.parts[0]
    .map((c) => ({ ...c, start: round(c.t) }))
    .sort((a, b) => a.start - b.start);
  let nextEvent = 0,
    nextChord = 0,
    soundingEvents = [];
  let out =
    '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>' +
    xml(song.name) +
    '</work-title></work><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">';
  for (let bar = 0; bar < song.bars; bar++) {
    const start = bar * ticks,
      end = start + ticks;
    out += '<measure number="' + (bar + 1) + '">';
    if (bar === 0) {
      const unit = Number.isInteger(song.meter)
        ? 4
        : Number.isInteger(song.meter * 2)
          ? 8
          : 16;
      out +=
        "<attributes><divisions>4</divisions><key><fifths>" +
        fifths +
        "</fifths><mode>" +
        (song.minor ? "minor" : "major") +
        "</mode></key><time><beats>" +
        (song.meter * unit) / 4 +
        "</beats><beat-type>" +
        unit +
        '</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes><direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' +
        song.bpm +
        '</per-minute></metronome></direction-type><sound tempo="' +
        song.bpm +
        '"/></direction>';
    }
    const chords = [];
    while (nextChord < harmony.length && harmony[nextChord].start < end)
      chords.push(harmony[nextChord++]);
    soundingEvents = soundingEvents.filter((x) => x.end > start);
    while (nextEvent < events.length && events[nextEvent].start < end)
      soundingEvents.push(events[nextEvent++]);
    for (const hand of [1, 2]) {
      if (hand === 2)
        out += "<backup><duration>" + ticks + "</duration></backup>";
      const part = soundingEvents.filter((e) => e.hand === hand);
      const boundaries = [
        ...new Set([
          start,
          end,
          ...part.flatMap((x) => [
            Math.max(start, x.start),
            Math.min(end, x.end),
          ]),
          ...(hand === 1 ? chords.map((x) => x.start) : []),
        ]),
      ].sort((a, b) => a - b);
      for (let i = 1; i < boundaries.length; i++) {
        let pos = boundaries[i - 1];
        if (hand === 1)
          for (const c of chords.filter((x) => x.start === pos)) {
            out +=
              "<harmony><root>" +
              pitch(c.n, flat, true) +
              '</root><kind text="' +
              xml(c.q) +
              '">' +
              (kinds[c.q] || "other") +
              "</kind><inversion>" +
              c.i +
              "</inversion><staff>1</staff></harmony>";
          }
        const sounding = part.filter((x) => x.start <= pos && x.end > pos);
        const notes = [...new Map(sounding.map((x) => [x.n, x])).values()];
        if (!notes.length) notes.push(null);
        while (pos < boundaries[i]) {
          const [duration, type] = lengths.find(
            ([len]) => len <= boundaries[i] - pos,
          );
          notes.forEach((note, j) => {
            const ties = [];
            if (note && note.start < pos) ties.push("stop");
            if (
              note &&
              note.end > pos + duration &&
              pos + duration < ticks * song.bars
            )
              ties.push("start");
            out +=
              "<note>" +
              (j ? "<chord/>" : "") +
              (note
                ? "<pitch>" + pitch(note.n, flat) + "</pitch>"
                : "<rest/>") +
              "<duration>" +
              duration +
              "</duration>" +
              ties.map((t) => '<tie type="' + t + '"/>').join("") +
              "<voice>" +
              hand +
              "</voice><type>" +
              type +
              "</type>" +
              ([3, 6, 12, 24].includes(duration) ? "<dot/>" : "") +
              "<staff>" +
              hand +
              "</staff>" +
              (ties.length
                ? "<notations>" +
                  ties.map((t) => '<tied type="' + t + '"/>').join("") +
                  "</notations>"
                : "") +
              "</note>";
          });
          pos += duration;
        }
      }
    }
    out += "</measure>";
  }
  return out + "</part></score-partwise>";
}
export function midiFile(song) {
  const file = new midi.Midi();
  file.header.setTempo(song.bpm);
  const denom = Number.isInteger(song.meter) ? 4 : 8;
  file.header.timeSignatures.push({
    ticks: 0,
    timeSignature: [(song.meter * denom) / 4, denom],
  });
  const parts = tracks.map((name, k) => {
    const track = file.addTrack();
    track.name = name;
    track.channel = [0, 1, 9, 2][k];
    if (k === 3) track.instrument.number = 38;
    return track;
  });
  for (const [t, n, d, v, k] of performanceEvents(song)) {
    if (d > 0 && v)
      parts[k].addNote({
        midi:
          k === 2 ? [36, 38, 39, 42, 46, 56][n] : Math.max(0, Math.min(127, n)),
        ticks: Math.round(t * file.header.ppq),
        durationTicks: Math.max(1, Math.round(d * file.header.ppq)),
        velocity: Math.min(1, v),
      });
  }
  return file.toArray();
}
let display,
  lastBeat = -1,
  nextBeat = 0;
export function cursor(beat) {
  if (!display || beat === lastBeat) return;
  const c = display.cursor;
  if (beat < lastBeat) {
    c.reset();
    nextBeat = 0;
  }
  if (beat >= nextBeat) {
    while (
      !c.Iterator.EndReached &&
      c.Iterator.CurrentSourceTimestamp.RealValue * 4 <= beat + 0.001
    )
      c.next();
    nextBeat = c.Iterator.EndReached
      ? Infinity
      : c.Iterator.CurrentSourceTimestamp.RealValue * 4;
    c.previous();
    const el = c.cursorElement;
    const container = document.querySelector("#pages");
    if (container && el) {
      const bounds = el.getBoundingClientRect(),
        view = container.getBoundingClientRect();
      if (bounds.bottom > view.bottom || bounds.top < view.top)
        container.scrollTop += bounds.top - view.top - 45;
    }
  }
  lastBeat = beat;
}
export async function mountScore(song, target, beat) {
  display = null;
  lastBeat = -1;
  nextBeat = 0;
  try {
    const module = await import("opensheetmusicdisplay");
    const OSMD =
      module.OpenSheetMusicDisplay || module.default.OpenSheetMusicDisplay;
    if (!target.isConnected) return;
    const score = new OSMD(target, {
      backend: "canvas",
      autoResize: false,
      pageFormat: "A4 P",
      pageBackgroundColor: "#ffffff",
      drawPartNames: false,
      followCursor: false,
    });
    await score.load(musicXML(song));
    if (!target.isConnected) return;
    score.render();
    score.cursor.show();
    display = score;
    cursor(beat);
  } catch (err) {
    target.textContent = "Could not display this score. " + err.message;
    console.error(err);
  }
}
export function releaseScore() {
  display = null;
}
export function scoreHTML(song) {
  const entries = song.parts
    .flatMap((notes, k) => (k === 2 ? [] : notes.map((x, j) => ({ x, k, j }))))
    .sort((a, b) => a.x.t - b.x.t);
  return (
    '<section class="notation"><div class="tools"><label>Grid <select data-change="quantize"><option value="1">1/16</option><option value="2" ' +
    (song.quantize === 2 ? "selected" : "") +
    ">1/8</option></select></label>" +
    (song.performance
      ? '<label>Right hand from <input type="number" min="21" max="108" data-change="split" value="' +
        (song.split ?? 60) +
        '"></label>'
      : "") +
    '<select aria-label="Edit score event" data-change="editScore"><option value="">Edit a note or chord</option>' +
    entries
      .map(
        ({ x, k, j }) =>
          '<option value="' +
          k +
          "-" +
          j +
          '">Bar ' +
          (Math.floor(x.t / song.meter) + 1) +
          " · " +
          tracks[k] +
          " · " +
          (k ? label(x.n) : title(x)) +
          "</option>",
      )
      .join("") +
    "</select>" +
    ["PDF", "PNG", "MusicXML", "MIDI", "WAV", "Cadence"]
      .map((x) => '<button data-act="output:' + x + '">' + x + "</button>")
      .join("") +
    '</div><p>Grand staff · Piano and bass. MIDI and WAV include the audible mix.</p><div id="pages"></div></section>'
  );
}
export async function output(song, format) {
  const name = song.name.replace(/[^a-z0-9 ._-]/gi, "_");
  if (format === "MIDI") return deliver(name + ".mid", midiFile(song));
  if (format === "MusicXML")
    return deliver(
      name + ".musicxml",
      new TextEncoder().encode(musicXML(song)),
    );
  if (format === "WAV") return deliver(name + ".wav", await waveFile(song));
  const pages = [...document.querySelectorAll("#pages canvas")];
  if (!display || !pages.length)
    throw Error("Wait for the score to finish rendering.");
  if (format === "PNG") {
    for (const [i, page] of pages.entries()) {
      const blob = await new Promise((resolve) =>
        page.toBlob(resolve, "image/png"),
      );
      await deliver(
        name + "-" + (i + 1) + ".png",
        new Uint8Array(await blob.arrayBuffer()),
      );
    }
    return;
  }
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  pages.forEach((page, i) => {
    if (i) pdf.addPage();
    pdf.addImage(page.toDataURL("image/jpeg", 0.97), "JPEG", 0, 0, 210, 297);
  });
  await deliver(name + ".pdf", new Uint8Array(pdf.output("arraybuffer")));
}
