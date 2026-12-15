import midi from "@tonejs/midi";
import { verifiedResult } from "./results.ts";
import { unzipSync, strFromU8 } from "fflate";
import { blank, pc, types, names } from "../theory/music.js";
export async function decode(file) {
  const context = new OfflineAudioContext(1, 1, 44100);
  return context.decodeAudioData(await file.arrayBuffer());
}
function analyze(data, status, signal, compact) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL("./analysis.js", import.meta.url), {
      type: "module",
    });
    function stop() {
      signal.removeEventListener("abort", cancel);
      w.terminate();
    }
    function cancel() {
      stop();
      reject(signal.reason);
    }
    w.onerror = (e) => {
      stop();
      reject(Error(e.message));
    };
    w.onmessage = ({ data }) => {
      if (data.progress != null)
        return status("Analyzing audio · " + data.progress + "%");
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data);
    };
    signal.addEventListener("abort", cancel, { once: true });
    w.postMessage({ data, compact }, [data.buffer]);
  });
}
function estimate(p, profiles) {
  const all = Array(12).fill(0);
  for (let { t, a } of profiles) {
    a.forEach((x, i) => (all[i] += x));
    if (p.parts[0].length && p.symbols) continue;
    let scores = [];
    for (let r = 0; r < 12; r++)
      for (let q of ["", "m", "7", "m7", "maj7", "dim"]) {
        let score =
          types[q].reduce((s, n) => s + a[pc(r + n)], 0) /
            Math.sqrt(types[q].length) +
          a[r] * 0.12;
        scores.push({ score, n: r + 48, q });
      }
    scores.sort((a, b) => b.score - a.score);
    let { score, n, q } = scores[0],
      last = p.parts[0].at(-1);
    if (!score) continue;
    if (last && last.n === n && last.q === q) continue;
    p.parts[0].push({
      n,
      q,
      t,
      i: 0,
      uncertain: scores[1].score > score * 0.9,
    });
  }
  let best = -1;
  if (!p.fixedKey)
    for (let r = 0; r < 12; r++) {
      let score =
        [0, 2, 4, 5, 7, 9, 11].reduce((s, i) => s + all[pc(r + i)], 0) +
        0.25 * Math.max(all[r], all[pc(r + 9)]);
      if (score > best) {
        best = score;
        p.minor = all[pc(r + 9)] > all[r];
        p.key = p.minor ? pc(r + 9) : r;
      }
    }
  p.parts[0].forEach(
    (c, i, a) => (c.d = (a[i + 1]?.t ?? p.bars * p.meter) - c.t),
  );
}
function xml(text, p) {
  let doc = new DOMParser().parseFromString(text, "application/xml"),
    notes = [],
    div = 1;
  const get = (el, s, d = "") => el.querySelector(s)?.textContent ?? d;
  p.bpm = +doc.querySelector("sound[tempo]")?.getAttribute("tempo") || 96;
  p.meter = (+get(doc, "beats", 4) * 4) / +get(doc, "beat-type", 4);
  if (
    doc.querySelector("parsererror") ||
    !Number.isFinite(p.meter) ||
    p.meter < 0.25 ||
    p.meter > 64
  )
    throw Error("Invalid MusicXML file or time signature.");
  if (doc.querySelector("fifths")) {
    p.minor = get(doc, "mode") === "minor";
    p.key = pc(+get(doc, "fifths") * 7 + (p.minor ? 9 : 0));
    p.fixedKey = true;
  }
  for (let part of doc.querySelectorAll("part")) {
    let t = 0,
      last = 0;
    for (let bar of part.querySelectorAll("measure")) {
      let end = t;
      for (let item of bar.children) {
        div = +get(item, "divisions", div);
        let d = +get(item, "duration") / div;
        if (!Number.isFinite(d) || d < 0 || div <= 0)
          throw Error("Invalid MusicXML duration.");
        switch (item.localName) {
          case "backup":
            t -= d;
            break;
          case "forward":
            t += d;
            break;
          case "harmony": {
            const kind = get(item, "kind"),
              q = {
                major: "",
                minor: "m",
                dominant: "7",
                "major-seventh": "maj7",
                "minor-seventh": "m7",
                diminished: "dim",
                "diminished-seventh": "dim7",
                "half-diminished": "m7b5",
                "major-sixth": "6",
                "suspended-second": "sus2",
                "dominant-ninth": "9",
                "minor-ninth": "m9",
                "major-ninth": "maj9",
                "suspended-fourth": "sus4",
                augmented: "aug",
              }[kind];
            p.parts[0].push({
              n:
                48 +
                pc(
                  names.indexOf(get(item, "root-step")) +
                    Number(get(item, "root-alter")),
                ),
              t: t + Number(get(item, "offset")) / div,
              q: q ?? "",
              i: +get(item, "inversion"),
              uncertain: q == null,
            });
            p.symbols = true;
            break;
          }
          case "note":
            if (!item.querySelector("chord")) {
              last = t;
              t += d;
            }
            if (item.querySelector("pitch") && d)
              notes.push({
                t: last,
                d,
                n:
                  12 * (1 + Number(get(item, "octave"))) +
                  names.indexOf(get(item, "step")) +
                  Number(get(item, "alter")),
              });
        }
        end = Math.max(end, t);
      }
      t = end;
    }
  }
  return notes;
}
export async function loadSong(
  file,
  status,
  signal = new AbortController().signal,
  compact = false,
) {
  let p = blank(file.name.replace(/\.\w+$/, "")),
    profiles = [],
    duration = 0;
  if (/\.(mp3|wav|mp4)$/i.test(file.name)) {
    const audio = await decode(file).catch(() => {
      throw Error(
        "No decodable audio track. Try a WAV, MP3 or MP4 with AAC audio.",
      );
    });
    let mono = audio.getChannelData(0).slice();
    if (audio.numberOfChannels > 1) {
      let right = audio.getChannelData(1);
      for (let i = 0; i < mono.length; i++) mono[i] = (mono[i] + right[i]) / 2;
    }
    p.peaks = [];
    for (let i = 0; i < mono.length; i += 441) {
      let peak = 0;
      for (let j = i; j < Math.min(mono.length, i + 441); j++)
        peak = Math.max(peak, Math.abs(mono[j]));
      p.peaks.push(Math.round(peak * 255));
    }
    signal.throwIfAborted();
    const result = verifiedResult(await analyze(mono, status, signal, compact));
    p.beats = result.beats;
    p.parts[1] = result.notes;
    p.original = p.bpm = result.bpm;
    profiles = result.profiles;
    duration = (audio.duration * p.bpm) / 60;
    p.recording = file;
  } else {
    let notes;
    if (/\.midi?$/i.test(file.name)) {
      const { tracks, header } = new midi.Midi(await file.arrayBuffer());
      p.bpm = Math.round(header.tempos[0]?.bpm || 96);
      const sig = header.timeSignatures[0]?.timeSignature;
      if (sig) p.meter = (sig[0] * 4) / sig[1];
      notes = tracks
        .filter((x) => !x.instrument.percussion)
        .flatMap((x) =>
          x.notes.map((y) => ({
            n: y.midi,
            t: y.ticks / header.ppq,
            d: y.durationTicks / header.ppq,
          })),
        );
    } else if (/\.mxl$/i.test(file.name)) {
      const files = unzipSync(new Uint8Array(await file.arrayBuffer()));
      notes = xml(
        strFromU8(
          files[
            Object.keys(files).find(
              (s) => !s.startsWith("META-INF") && /xml$/i.test(s),
            )
          ],
        ),
        p,
      );
    } else notes = xml(await file.text(), p);
    if (!notes.length) throw Error("No pitched notes found.");
    notes.sort((a, b) => a.t - b.t || b.n - a.n);
    for (let x of notes) {
      duration = Math.max(duration, x.t + x.d);
      if (x.t !== p.parts[1].at(-1)?.t) p.parts[1].push(x);
    }
    if (
      !Number.isFinite(duration) ||
      duration > 100000 * p.meter ||
      !Number.isFinite(p.meter) ||
      p.meter < 0.25 ||
      p.meter > 64
    )
      throw Error("Unsupported duration or time signature.");
    const windowSize = Math.min(2, p.meter);
    let next = 0,
      sounding = [];
    for (let t = 0; t < duration; t += windowSize) {
      let a = Array(12).fill(0);
      while (next < notes.length && notes[next].t < t + windowSize)
        sounding.push(notes[next++]);
      sounding = sounding.filter((x) => x.t + x.d > t);
      for (const x of sounding) a[pc(x.n)] += Math.min(1, x.d);
      profiles.push({ t, a });
    }
  }
  p.bars = Math.max(1, Math.ceil(duration / p.meter));
  estimate(p, profiles);
  return p;
}
