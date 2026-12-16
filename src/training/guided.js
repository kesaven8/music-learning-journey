import * as audio from "../audio/audio.js";
import { midiName, playback } from "../midi/studio.js";
import { label } from "../theory/music.js";
import { gradePassage, matchWindow, passageTargets } from "./passage.js";

function locationAt(beat, meter) {
  const bar = Math.floor(beat / meter);
  const localBeat = Number((beat - bar * meter + 1).toFixed(2));
  return `Bar ${bar + 1} · Beat ${localBeat}`;
}

function report(results, start, bpm, meter) {
  const counts = { "On time": 0, Early: 0, Late: 0, Missed: 0, Extra: 0 };
  const rows = results.map(({ n, ms, status, delta, uncertain }) => {
    counts[status]++;
    const offset = Math.round(delta);
    const timing = delta == null ? "—" : `${offset > 0 ? "+" : ""}${offset} ms`;
    return `<tr><td>${locationAt(start + ms * bpm / 60000, meter)}</td>
      <td>${label(n)}${uncertain ? " (estimated)" : ""}</td>
      <td data-grade="${status}">${status}</td><td>${timing}</td></tr>`;
  });
  const summary = Object.entries(counts)
    .map(([name, total]) => `<span data-grade="${name}">${name} <b>${total}</b></span>`)
    .join("");
  return `<div class="guided-counts" role="status">${summary}</div>
    <div class="guided-list" tabindex="0"><table aria-label="Note feedback">
    <thead><tr><th>Position</th><th>Note</th><th>Result</th><th>Offset</th></tr></thead>
    <tbody>${rows.join("")}</tbody></table></div>`;
}

export function guidedPractice(panel, song, start, end, delay, metro, connect) {
  const { bpm, meter } = song;
  const count = Math.ceil(meter);
  const targets = passageTargets(song.parts[1], start, end, bpm);
  const duration = ((end - start) * 60000) / bpm;
  const backing = {
    ...song,
    parts: [song.parts[0], [], song.parts[2], song.parts[3]],
    mix: song.mix.map((track, index) =>
      index === 1 ? { ...track, mute: true, solo: false } : track,
    ),
  };
  const audible = audio.performanceEvents(backing, start, end).some(
    (event) => event[3] > 0,
  );
  const held = new Map();
  let running = false;
  let frame;
  let played = [];
  let completed = false;
  const range = start % meter === 0 && end % meter === 0
    ? end - start === meter ? `Bar ${end / meter}` : `Bars ${start / meter + 1}–${end / meter}`
    : `${locationAt(start, meter)} to ${locationAt(end, meter)}`;
  panel.innerHTML = `<strong>${range} · ${bpm} BPM</strong>
    <div class="guided-source">${audible ? "Melody muted · Project backing" : "No audible backing · Click only"}</div>
    <div class="guided-status" role="status"></div>
    <button type="button" class="guided-action on"></button>
    <div class="guided-report"></div>`;
  const status = panel.querySelector(".guided-status");
  const action = panel.querySelector(".guided-action");
  const feedback = panel.querySelector(".guided-report");

  function ready(message) {
    if (!targets.length) {
      status.textContent = "No melody notes start here. Close this window and select another passage with Bars or the loop handles.";
      action.hidden = true;
      return;
    }
    status.textContent = message || midiName() || "Connect a MIDI keyboard to play the melody.";
    action.textContent = midiName() ? (completed ? "Retry" : "Start attempt") : "Connect MIDI";
  }

  function stop() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(frame);
    audio.stop();
    playback(false);
    for (const release of held.values()) release();
    held.clear();
  }

  function interrupt(message = "Attempt stopped. Start again when ready.") {
    stop();
    ready(message);
  }

  function midiChanged(disconnected) {
    if (disconnected) {
      interrupt(midiName()
        ? "Keyboard disconnected. Start again with a connected keyboard."
        : "Keyboard disconnected. Reconnect to start a new attempt.");
    } else if (!running) ready();
  }

  function elapsed(timestamp) {
    const age = timestamp > 0 ? Math.max(0, performance.now() - timestamp) : 0;
    return ((audio.position(delay + age) - start) * 60000) / bpm;
  }

  function note(n, velocity, timestamp) {
    if (!running) return;
    const ms = elapsed(timestamp);
    held.get(n)?.();
    held.delete(n);
    if (!velocity) return;
    held.set(n, audio.playKey(n, velocity / 127));
    if (ms >= -matchWindow && ms <= duration + matchWindow)
      played.push({ n, ms });
  }

  function update() {
    const ms = elapsed();
    if (ms >= duration + matchWindow) {
      stop();
      completed = true;
      ready("Attempt complete");
      feedback.innerHTML = report(gradePassage(targets, played, duration), start, bpm, meter);
      action.focus();
      return;
    }
    const beat = ms * bpm / 60000;
    const position = ms < 0
      ? `Count in · ${Math.min(count, Math.ceil(-beat))}`
      : ms >= duration ? "Finishing…" : locationAt(start + Math.floor(beat), meter);
    if (status.textContent !== position) status.textContent = position;
    frame = requestAnimationFrame(update);
  }

  action.onclick = async () => {
    if (running) {
      interrupt();
      return;
    }
    if (!midiName()) {
      action.disabled = true;
      status.textContent = "Connecting…";
      try {
        await connect();
        ready();
      } catch (error) {
        ready(error.message);
      } finally {
        action.disabled = false;
      }
      return;
    }
    played = [];
    feedback.replaceChildren();
    running = true;
    action.textContent = "Stop attempt";
    try {
      audio.play(backing, start, end, count, metro || !audible, null, null);
      playback(true);
      update();
    } catch (error) {
      interrupt(error.message);
    }
  };
  ready();
  return { note, stop, interrupt, midiChanged };
}
