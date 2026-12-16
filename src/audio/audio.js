import { tones } from "../theory/music.js";
let ctx,
  master,
  noise,
  start,
  origin,
  tempo,
  timer,
  source,
  project,
  click,
  loopStart,
  loopEnd;
export function init() {
  if (!ctx) {
    ctx = new AudioContext();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    let a = noise.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1;
  }
  ctx.resume();
}
export function stop() {
  clearInterval(timer);
  source?.stop();
  source = null;
  master?.disconnect();
  master = null;
  project = null;
  timer = null;
}
function rawBeat(delay = 0) {
  return origin + ((ctx.currentTime - start - delay / 1000) * tempo) / 60;
}
export function position(delay) {
  const b = rawBeat(delay);
  return loopStart != null && b >= loopEnd
    ? loopStart + ((b - loopStart) % (loopEnd - loopStart))
    : b;
}
function sound(
  n,
  t,
  d,
  v,
  k = 1,
  from = null,
  out = master,
  engine = ctx,
  instrument = project,
) {
  const amp = engine.createGain(),
    drum = k === 2,
    bass = k === 3;
  const s =
    drum && n !== 0 ? engine.createBufferSource() : engine.createOscillator();
  let f = (m) => 440 * 2 ** ((m - 69) / 12);
  if (s.buffer !== undefined) {
    s.buffer = noise;
    const filter = engine.createBiquadFilter();
    filter.type = n >= 3 ? "highpass" : "bandpass";
    filter.frequency.value = [0, 1500, 2300, 7600, 6700, 3900][n];
    s.connect(filter).connect(amp);
    d = [0, 0.18, 0.12, 0.05, 0.4, 0.09][n];
  } else {
    const kickBass = bass && !instrument?.sub;
    if (kickBass) {
      const drive = engine.createWaveShaper();
      drive.curve = Float32Array.from({ length: 257 }, (_, i) =>
        Math.tanh((i - 128) / 74),
      );
      s.connect(drive).connect(amp);
    } else s.connect(amp);
    s.type = drum || bass || k === 4 ? "sine" : "triangle";
    s.frequency.setValueAtTime(drum ? 165 : from != null ? f(from) : f(n), t);
    if (kickBass && from == null) {
      s.frequency.setValueAtTime(f(n) * 2.2, t);
      s.frequency.exponentialRampToValueAtTime(f(n), t + 0.038);
    }
    if (drum) {
      s.frequency.exponentialRampToValueAtTime(43, t + 0.1);
      d = 0.32;
    }
    if (from != null)
      s.frequency.exponentialRampToValueAtTime(f(n), t + Math.min(0.12, d));
  }
  amp.connect(out);
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(
    v * (bass ? 0.28 : drum ? 0.36 : 0.14),
    t + 0.004,
  );
  amp.gain.exponentialRampToValueAtTime(
    bass ? 0.08 * v + 0.0001 : 0.0001,
    t + (drum ? d : Math.max(0.05, d * 1.6)),
  );
  amp.gain.setTargetAtTime(0, t + d, 0.018);
  s.start(t);
  s.stop(t + d + 0.1);
  return s;
}

// A cue owns its voices so replacing it never interrupts held keyboard notes.
export function playPhrase(notes, bpm, finished) {
  init();
  const voices = new Set();
  const origin = ctx.currentTime;
  const seconds = 60 / bpm;
  let next = 0;
  let timer;
  function schedule() {
    const now = ctx.currentTime;
    while (next < notes.length && origin + notes[next].t * seconds <= now + 0.15) {
      const note = notes[next++];
      const at = origin + note.t * seconds;
      const duration = at + note.d * seconds - Math.max(now, at);
      if (duration <= 0 || note.velocity === 0) continue;
      const voice = sound(note.n, Math.max(now, at), duration,
        note.velocity ?? 0.83, 1, null, ctx.destination);
      voices.add(voice);
      voice.onended = () => voices.delete(voice);
    }
    if (next < notes.length || voices.size) timer = setTimeout(schedule, 25);
    else finished();
  }
  schedule();
  return () => {
    clearTimeout(timer);
    for (const voice of voices) voice.stop();
    voices.clear();
  };
}
export function preview(ns, k) {
  init();
  ns.forEach((n) =>
    sound(n, ctx.currentTime, 0.6, 0.7, k, null, ctx.destination),
  );
}
export function play(p, beat, end, count, metro, recording, repeatFrom) {
  stop();
  init();
  project = p;
  click = metro;
  master = ctx.createDynamicsCompressor();
  master.connect(ctx.destination);
  origin = beat;
  tempo = p.bpm;
  loopStart = repeatFrom;
  loopEnd = end;
  const sec = 60 / tempo;
  start = ctx.currentTime + 0.045 + count * sec;
  for (let j = 1; j <= count; j++) sound(84, start - j * sec, 0.07, 0.7, 4);
  function scheduleRecording(at, offset) {
    const seconds = (offset * 60) / p.original;
    if (seconds >= recording.duration) return;
    source = ctx.createBufferSource();
    source.buffer = recording;
    source.playbackRate.value = tempo / p.original;
    source.connect(master);
    source.start(at, seconds, ((end - offset) * 60) / p.original);
  }
  if (recording) scheduleRecording(start, beat);
  let nextRepeat = end;
  const events = performanceEvents(
    p,
    repeatFrom ?? origin,
    end,
    click,
    recording,
  );
  let i = 0,
    cycle = 0;
  function schedule() {
    if (repeatFrom == null && rawBeat() >= end) {
      clearInterval(timer);
      return;
    }
    if (recording && repeatFrom != null) {
      while (nextRepeat <= rawBeat() + 0.35) {
        scheduleRecording(start + (nextRepeat - origin) * sec, repeatFrom);
        nextRepeat += end - repeatFrom;
      }
    }
    if (!events.length) return;
    while (events[i] && events[i][0] + cycle <= rawBeat() + 0.35) {
      const [b, n, d, v, k, from] = events[i++];
      const at = b + cycle;
      if (at + d > origin && d > 0 && v)
        sound(
          n,
          start + Math.max(0, at - origin) * sec,
          Math.min(d, at + d - origin) * sec,
          v,
          k,
          from,
        );
      if (i === events.length && repeatFrom != null) {
        cycle += end - repeatFrom;
        i = 0;
      }
    }
  }
  schedule();
  timer = setInterval(schedule, 25);
}
export function performanceEvents(
  p,
  beat = 0,
  end = p.bars * p.meter,
  click = false,
  recording = false,
) {
  const events = [];
  if (click)
    for (let b = Math.ceil(beat); b < end; b++)
      events.push([b, b % p.meter ? 80 : 87, 0.06, 0.65, 4]);
  if (!recording)
    p.parts.forEach((part, k) => {
      let m = p.mix[k];
      if (m.mute || (p.mix.some((x) => x.solo) && !m.solo)) return;
      let sorted = part.slice().sort((a, b) => a.t - b.t);
      sorted.forEach(({ n, t, d, accent, ...rest }, i) => {
        if (t >= end || t + d <= beat) return;
        const add = (pitch, time, len, from) => {
          if (time >= end || time + len <= beat) return;
          events.push([
            Math.max(time, beat),
            pitch,
            Math.min(time + len, end) - Math.max(time, beat),
            (m.level / 100) * (rest.velocity ?? (accent ? 1.4 : 0.83)),
            k,
            from,
          ]);
        };
        if (!k) {
          const notes = tones({ n, ...rest });
          if (p.style === 1)
            for (let j = 0; j < d; j += 0.5)
              add(
                notes[Math.round(j * 2) % notes.length],
                t + j,
                Math.min(0.7, d - j),
              );
          else
            notes.forEach((x) => {
              if (!p.style) add(x, t, d);
              else
                for (let j = 0; j < d; j += 1.5)
                  add(x, t + j, Math.min(0.48, d - j));
            });
        } else if (k === 2)
          add(n, t + (Math.round(t * 4) % 2 ? p.swing / 400 : 0), d);
        else {
          const prev = sorted[i - 1],
            next = sorted[i + 1],
            slide = k === 3 && p.glide && !p.sub;
          add(
            n,
            t,
            slide && next ? Math.min(d, next.t - t) : d,
            slide && prev && prev.t + prev.d > t ? prev.n : null,
          );
        }
      });
    });
  return events.sort((a, b) => a[0] - b[0]);
}

export function playKey(n, velocity) {
  init();
  const voice = ctx.createOscillator(),
    gain = ctx.createGain();
  voice.type = "triangle";
  voice.frequency.value = 440 * 2 ** ((n - 69) / 12);
  gain.gain.value = 0.12 * velocity;
  voice.connect(gain).connect(ctx.destination);
  voice.start();
  return () => {
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    voice.stop(ctx.currentTime + 0.12);
  };
}
export async function waveFile(p) {
  init();
  const rate = 44100,
    sec = 60 / p.bpm;
  const context = new OfflineAudioContext(
    1,
    Math.ceil((p.bars * p.meter * sec + 0.45) * rate),
    rate,
  );
  const bus = context.createDynamicsCompressor();
  bus.connect(context.destination);
  for (const [b, n, d, v, k, from] of performanceEvents(p))
    if (d > 0 && v) sound(n, b * sec, d * sec, v, k, from, bus, context, p);
  const data = (await context.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(44 + data.length * 2),
    view = new DataView(bytes.buffer);
  for (const [offset, value] of [
    [0, "RIFF"],
    [8, "WAVEfmt "],
    [36, "data"],
  ])
    bytes.set(new TextEncoder().encode(value), offset);
  for (const [i, value] of [
    [4, bytes.length - 8],
    [16, 16],
    [20, 65537],
    [24, rate],
    [28, rate * 2],
    [32, 1048578],
    [40, data.length * 2],
  ])
    view.setUint32(i, value, true);
  data.forEach((v, i) =>
    view.setInt16(
      44 + i * 2,
      Math.round(Math.max(-1, Math.min(1, v)) * 32767),
      true,
    ),
  );
  return bytes;
}
export function excerpt(buffer, note, bpm) {
  init();
  stop();
  source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(ctx.currentTime, (note.t * 60) / bpm, (note.d * 60) / bpm);
}
