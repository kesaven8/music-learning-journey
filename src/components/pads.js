import { init, playKey, playPhrase } from "../audio/audio.js";
import { midiName, playback } from "../midi/studio.js";
import { esc, range } from "./ui.js";
import { label } from "../theory/music.js";

export function copyPhrase(melody, start, end) {
  const selected = melody.filter(note => note.t >= start && note.t < end)
    .sort((a, b) => a.t - b.t);
  return selected.map(({ n, t, d, velocity }) => ({
    n, t: t - selected[0].t, d: Math.min(d, end - t), velocity,
  }));
}

function mapping(binding) {
  return binding ? `Ch ${binding.channel + 1} · ${label(binding.note)}` : "On screen";
}

export function melodyPads(panel, song, selection, connect, save) {
  const pads = song.pads ?? Array(8).fill(null);
  const held = new Map();
  let bpm = song.cueBpm ?? Math.min(300, Math.max(20, song.bpm));
  let monitor = song.monitorKeys ?? true;
  let cancelCue;
  let learning = null;
  let closed = false;
  let paused = false;
  const find = selector => panel.querySelector(selector);
  const message = text => { find(".pad-message").textContent = text; };

  function persist() {
    song.pads = pads;
    save();
  }

  function releaseKeys() {
    for (const release of held.values()) release();
    held.clear();
  }

  function clearHighlight() {
    find(".pad-playing")?.classList.remove("pad-playing");
    cancelCue = null;
  }

  function stop() {
    cancelCue?.();
    clearHighlight();
  }

  function updateTempo() {
    const field = find("[type=number]");
    if (!field) return;
    const entered = field.valueAsNumber;
    if (Number.isFinite(entered)) bpm = Math.min(300, Math.max(20, entered));
    field.value = bpm;
    if (song.cueBpm === bpm) return;
    song.cueBpm = bpm;
    save();
  }

  function trigger(notes, control) {
    updateTempo();
    stop();
    control.classList.add("pad-playing");
    cancelCue = playPhrase(notes, bpm, clearHighlight);
  }

  function interrupt() {
    stop();
    releaseKeys();
    learning = null;
    paused = true;
    if (!closed) message("Performance paused. Tap a control to resume.");
    playback(false);
  }

  function resume() {
    if (!paused || closed) return;
    paused = false;
    init();
    playback(true);
    message("");
  }
  panel.addEventListener("pointerdown", resume, true);
  panel.addEventListener("keydown", resume, true);

  function midiChanged(disconnected) {
    if (closed) return;
    if (disconnected) {
      releaseKeys();
      learning = null;
      message("MIDI disconnected. On-screen pads are available.");
    }
    const device = find("[data-command=connect]");
    if (device) device.textContent = midiName() || "Connect MIDI";
  }

  async function ensureMidi() {
    try {
      await connect();
      if (closed) return false;
      midiChanged(false);
      return true;
    } catch (error) {
      if (!closed) message(error.message);
      return false;
    }
  }

  function note(n, velocity, channel) {
    const key = channel * 128 + n;
    held.get(key)?.();
    held.delete(key);
    if (!velocity || document.hidden || closed || paused) return;
    if (learning !== null) {
      const conflict = pads.findIndex(pad =>
        pad?.binding?.channel === channel && pad.binding.note === n);
      if (conflict !== -1 && conflict !== learning) {
        message(`Already assigned to pad ${conflict + 1} · ${pads[conflict].name}. Hit another pad.`);
        return;
      }
      const pad = pads[learning];
      pad.binding = { note: n, channel };
      learning = null;
      persist();
      showBank();
      message(`${pad.name} assigned to ${mapping(pad.binding)}`);
      return;
    }
    if (!find(".pad-bank")) return;
    const index = pads.findIndex(pad =>
      pad?.binding?.channel === channel && pad.binding.note === n);
    if (index >= 0) trigger(pads[index].notes, find(`[data-pad="${index}"]`));
    else if (monitor) held.set(key, playKey(n, velocity / 127));
  }

  function showBank() {
    stop();
    learning = null;
    panel.innerHTML = `<div class="pad-tools">
      <button type="button" data-command="connect">${esc(midiName() || "Connect MIDI")}</button>
      <label>Tempo <input type="number" min="20" max="300" value="${bpm}" aria-label="Cue BPM"> BPM</label>
      <label><input type="checkbox" ${monitor ? "checked" : ""}> Monitor keys</label>
      <button type="button" data-command="stop">Stop phrase</button>
    </div>
    <div class="pad-bank">${pads.map((pad, i) => `<div class="pad-slot">
      <button type="button" data-pad="${i}" ${pad ? "" : "disabled"}>
        <small>Pad ${i + 1}</small><strong>${pad ? esc(pad.name) : "Empty"}</strong>
        <small>${pad ? mapping(pad.binding) : ""}</small>
      </button>
      ${pad ? `<button type="button" data-edit="${i}" aria-label="Edit pad ${i + 1}">Edit · MIDI Learn</button>` : ""}
    </div>`).join("")}</div>
    <div class="pad-message" role="status"></div>`;
    if (!pads.some(Boolean)) message("Select a passage in Study and choose Save to pad.");
    find("[type=number]").onchange = updateTempo;
    find("[type=checkbox]").onchange = event => {
      monitor = event.target.checked;
      if (!monitor) releaseKeys();
      song.monitorKeys = monitor;
      save();
    };
    find("[data-command=stop]").onclick = stop;
    find("[data-command=connect]").onclick = async () => {
      if (await ensureMidi()) message("MIDI connected");
    };
    for (const button of panel.querySelectorAll("[data-pad]:enabled")) {
      const play = () => trigger(pads[Number(button.dataset.pad)].notes, button);
      button.onpointerdown = event => {
        if (event.button === 0) play();
      };
      button.onclick = event => {
        if (event.detail === 0) play();
      };
    }
    for (const button of panel.querySelectorAll("[data-edit]"))
      button.onclick = () => edit(Number(button.dataset.edit));
  }

  function edit(initial, incoming) {
    stop();
    releaseKeys();
    let slot = initial;
    const notes = incoming || pads[slot].notes;
    panel.innerHTML = `<div class="pad-editor">
      ${incoming ? `<label>Destination<select>${range(8).map(i =>
        `<option value="${i}">Pad ${i + 1} · ${esc(pads[i]?.name || "Empty")}</option>`).join("")}</select></label>`
        : `<strong>Pad ${slot + 1} · ${mapping(pads[slot].binding)}</strong>`}
      <label>Cue name<input type="text" maxlength="64" required></label>
      <div class="pad-tools">
        <button type="button" data-command="preview">Preview</button>
        <button type="button" data-command="save" class="on"></button>
        ${incoming ? "" : `<button type="button" data-command="learn">MIDI Learn</button>
          ${pads[slot].binding ? '<button type="button" data-command="unbind">Remove binding</button>' : ""}
          <button type="button" data-command="clear">Clear pad</button>`}
        <button type="button" data-command="back">Back to pads</button>
      </div>
      <div class="pad-message" role="status"></div>
    </div>`;
    const name = find("[type=text]");
    const submit = find("[data-command=save]");
    const preview = find("[data-command=preview]");
    function selectSlot(index) {
      slot = index;
      name.value = pads[slot]?.name || `Cue ${slot + 1}`;
      submit.textContent = incoming ? (pads[slot] ? "Replace phrase" : "Save to pad") : "Rename";
      message(`${notes.length} notes · ${bpm} BPM`);
    }
    selectSlot(slot);
    if (incoming) {
      const select = find("select");
      select.value = slot;
      select.onchange = () => selectSlot(Number(select.value));
    }
    preview.onclick = () => trigger(notes, preview);
    find("[data-command=back]").onclick = showBank;
    submit.onclick = () => {
      if (!name.value.trim()) return message("Enter a cue name.");
      pads[slot] = { name: name.value.trim(), notes, binding: pads[slot]?.binding };
      persist();
      showBank();
    };
    if (incoming) return;
    find("[data-command=learn]").onclick = async () => {
      stop();
      if (await ensureMidi() && preview.isConnected && !paused) {
        learning = slot;
        message("Hit a MIDI pad to assign it. Use a separate channel for piano keys.");
      }
    };
    const unbind = find("[data-command=unbind]");
    if (unbind) unbind.onclick = () => {
      delete pads[slot].binding;
      persist();
      showBank();
    };
    const clear = find("[data-command=clear]");
    clear.onclick = () => {
      learning = null;
      clear.textContent = "Confirm clear";
      clear.onclick = () => {
        pads[slot] = null;
        persist();
        showBank();
      };
    };
  }

  init();
  playback(true);
  if (selection?.length) edit(Math.max(0, pads.indexOf(null)), selection);
  else {
    showBank();
    if (selection) message("No melody notes start in this selection. Choose another range in Study.");
  }
  return {
    note, midiChanged, interrupt,
    close() {
      closed = true;
      interrupt();
    },
  };
}
