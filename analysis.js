import { EssentiaWASM } from "essentia.js/dist/essentia-wasm.es.js";
import Essentia from "essentia.js/dist/essentia.js-core.es.js";
self.onmessage = ({ data: { data, compact } }) => {
  try {
    const e = new Essentia(EssentiaWASM);
    const signal = e.arrayToVector(
      data.subarray(0, 44100 * (compact ? 20 : 60)),
    );
    const rhythm = e.RhythmExtractor2013(signal);
    let bpm = Math.round(rhythm.bpm) || 100;
    let beats = Array.from(e.vectorToArray(rhythm.ticks));
    signal.delete();
    const notes = [],
      profiles = [];
    const chunk = 44100 * (compact ? 6 : 20);
    for (let offset = 0; offset < data.length; offset += chunk) {
      const segment = e.arrayToVector(data.subarray(offset, offset + chunk));
      const { pitch, pitchConfidence } = e.PredominantPitchMelodia(segment);
      let last;
      for (let j = 0; j < pitch.size(); j++) {
        let f = pitch.get(j),
          n = Math.round(69 + 12 * Math.log2(f / 440)),
          t = (((offset + j * 128) / 44100) * bpm) / 60;
        if (!f || n < 36 || n > 96) {
          last = null;
          continue;
        }
        if (last?.n === n) last.d = t - last.t;
        else {
          last = { n, t, d: 0, uncertain: pitchConfidence.get(j) < 0.5 };
          notes.push(last);
        }
      }
      pitch.delete();
      pitchConfidence.delete();
      segment.delete();
      postMessage({
        progress: Math.min(
          99,
          Math.round(
            (Math.min(offset + chunk, data.length) / data.length) * 65,
          ),
        ),
      });
    }
    if (beats.length >= 2) {
      for (
        let t = beats.at(-1) + 60 / bpm;
        t < data.length / 44100;
        t += 60 / bpm
      )
        beats.push(t);
    }
    if (beats.length < 2)
      beats = Array.from(
        { length: Math.ceil(((data.length / 44100) * bpm) / 60) },
        (_, i) => (i * 60) / bpm,
      );
    for (const [i, time] of beats.entries()) {
      if (i % 32 === 0)
        postMessage({ progress: 65 + Math.floor((i / beats.length) * 34) });
      let frame = data.slice(
        Math.floor(time * 44100),
        Math.floor(time * 44100) + 8192,
      );
      if (frame.length < 8192) continue;
      let vector = e.arrayToVector(frame),
        window = e.Windowing(vector).frame,
        spectrum = e.Spectrum(window, 8192).spectrum;
      let { frequencies, magnitudes } = e.SpectralPeaks(spectrum);
      let h = e.HPCP(frequencies, magnitudes).hpcp;
      profiles.push({
        t: (time * bpm) / 60,
        a: Array.from({ length: 12 }, (_, i) => h.get((i + 3) % 12)),
      });
      for (let v of [vector, window, spectrum, frequencies, magnitudes, h])
        v.delete();
    }
    postMessage({
      beats: beats.map((time) => (time * bpm) / 60),
      notes: notes.filter((x) => x.d > (0.065 * bpm) / 60),
      profiles,
      bpm,
    });
  } catch (err) {
    postMessage({ error: String(err) });
  }
};
