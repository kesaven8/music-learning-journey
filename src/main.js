import { database } from "./storage/database.ts";
import { duplicateSection, transpose } from "./arrangement/sections.ts";
import { workspaces, refreshStudy } from "./components/workspaces.js";
import { practice } from "./training/practice.js";
import { guidedPractice } from "./training/guided.js";
import { melodyPads, copyPhrase } from "./components/pads.js";
import {
  scoreHTML,
  mountScore,
  cursor,
  output,
  releaseScore,
} from "./notation/score.js";
import { pack, unpack, merge } from "./storage/archive.js";
import { native, playback, deliver, preferences } from "./midi/studio.js";
import { videoId, sections, plot } from "./theory/song-study.js";
import { openVideo, receiveShares } from "./midi/studio.js";
import { esc, icon, button, select } from "./components/ui.js";
import {
  names,
  types,
  label,
  tones,
  tracks,
  blank,
  library,
} from "./theory/music.js";
import * as audio from "./audio/audio.js";
import { decode, loadSong } from "./analysis/imports.js";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dialog = $("dialog");
let stateLabel = "Saved",
  failure = "",
  clearDraft = false;
const store = await database((status) => {
  stateLabel = status;
  const label = $("#saveStatus");
  if (label) {
    label.textContent = status;
    label.classList.toggle("failed", status === "Save failed");
  }
},()=>{app.textContent="Close other Cadence tabs to finish upgrading your library."}).catch((err) => {
  app.textContent =
    "Unable to open your library. Check browser storage and reload. " +
    err.message;
  throw err;
});
const initial = store.initial;
let songs = initial.songs || [0, 1, 2].map(library),
  index = initial.current ?? +(localStorage.current || 0),
  p = songs[index] || songs[0],
  arr = false,
  k = 1,
  beat = 0,
  page = 0,
  loop = false,
  left = 0,
  right = p.meter * Math.min(p.bars, 4),
  snap = 0.25,
  playing = false,
  decoding = false,
  metro = false,
  count = false,
  original = false,
  buffer,
  ear = false,
  chosen,
  clip,
  undo = [],
  redo = [],
  low = 55;
let presets = initial.patterns;
let trash = initial.trash,
  prefs = preferences(initial.preferences),
  pending,
  controller,
  revision = 0;
let workspace = "";
let guided, performancePads;
function closeSession() {
  performancePads?.close();
  performancePads = null;
  guided?.stop();
  guided = null;
}
const trainer = practice({
  routeMidi(n, velocity, timestamp, channel) {
    if (performancePads) {
      performancePads.note(n, velocity, channel);
      return true;
    }
    if (!guided) return false;
    guided.note(n, velocity, timestamp);
    return true;
  },
  midiChanged(disconnected) {
    performancePads?.midiChanged(disconnected);
    guided?.midiChanged(disconnected);
  },
  song: () => p,
  songs: () => songs,
  beat: () => beat,
  settings: () => prefs,
  backing(take) {
    pause();
    audio.play(take, 0, take.bars * take.meter, 0, true, null, null);
    playback(true);
    return performance.now() + 45;
  },
  stop: pause,
  save,
  render,
  blank,
  view(name) {
    pause();
    ear = false;
    original = false;
    arr = false;
    app.classList.remove("expanded");
    workspace = name === "study" ? "" : name;
  },
  checkpoint: (song) =>
    store.checkpoint(song).catch((err) => {
      failure = err.message;
    }),
  take(song) {
    clearDraft = true;
    songs.push(song);
    open(songs.length - 1);
    workspace = "score";
    render();
  },
  async excerpt(note) {
    const song = p;
    try {
      const decoded = buffer || (await decode(song.recording));
      if (p !== song || workspace !== "train") return;
      buffer = decoded;
      audio.excerpt(decoded, note, song.original);
    } catch (err) {
      modal("Playback failed", esc(err.message));
    }
  },
  insert(chord, key, minor) {
    const t = Math.floor(beat * 4) / 4;
    if (p.parts[0].some((x) => x.t < t + p.meter && x.t + x.d > t)) {
      modal(
        "Occupied bar",
        "Choose an empty position or append a new bar." +
          button("appendChord", "Plus", "Append bar") +
          button("newHarmony", "Plus", "Start new project"),
      );
      pendingChord = { chord, key, minor };
      return;
    }
    putChord(chord, key, minor, t);
  },
});
let pendingChord;
function putChord(chord, key, minor, t) {
  checkpoint();
  if (!p.parts.some((part) => part.length)) {
    p.key = key;
    p.minor = minor;
  }
  p.parts[0].push({ ...chord, t, d: p.meter });
  p.parts[0].sort((a, b) => a.t - b.t);
  p.bars = Math.max(p.bars, Math.ceil((t + p.meter) / p.meter));
  seek(Math.min(t + p.meter, end() - 0.001));
  refresh();
}
function commit(data = {}, dirty) {
  const removeDraft = clearDraft;
  const result = store.write(
    {
      songs,
      trash,
      current: songs.indexOf(p),
      patterns: presets,
      preferences: prefs,
      ...data,
    },
    dirty,
    removeDraft,
  );
  return result.then(() => {
    if (removeDraft) clearDraft = false;
  });
}
function save(extra) {
  const dirty = [p];
  if (extra?.parts) dirty.push(extra);
  commit({}, dirty).catch((err) => {
    failure = err.message;
  });
}
async function recoverDraft() {
  const restored = [...songs, initial.draft];
  const current = restored.length - 1;
  modal("Saving recovered take", "Please wait…");
  try {
    await store.write(
      {
        songs: restored,
        current,
        trash,
        patterns: presets,
        preferences: prefs,
      },
      [initial.draft],
      true,
    );
    songs = restored;
    initial.draft = undefined;
    open(current);
  } catch (err) {
    modal(
      "Recovery failed",
      esc(err.message) + button("draft", "History", "Retry recovery"),
    );
  }
}
async function recovery() {
  pause();
  const revisions = await store.history(p.id);
  const estimate = await navigator.storage?.estimate?.().catch(() => null);
  const usage = estimate?.quota
    ? Math.round(estimate.usage / 1048576) +
      " MB of " +
      Math.round(estimate.quota / 1048576) +
      " MB used"
    : "Storage estimate unavailable";
  const warning =
    estimate?.usage >= estimate?.quota * 0.85
      ? " · Low space. Export a backup and empty trash."
      : "";
  modal(
    "Storage & recovery",
    "<p>" +
      'Cadence '+import.meta.env.CADENCE_VERSION+' · '+usage +
      warning +
      "</p>" +
      (stateLabel === "Save failed"
        ? "<p>" +
          esc(failure) +
          "</p>" +
          button("retry", "RefreshCw", "Retry save")
        : "") +
      button("backup", "Archive", "Back up library") +
      (trash.length ? button("purge", "Trash2", "Empty trash") : "") +
      "<strong>Recovery history · " +
      esc(p.name) +
      "</strong>" +
      (revisions
        .map((x, i) =>
          button(
            "previewRestore:" + i,
            "History",
            new Date(x.at).toLocaleString() + " · " + x.project.bars + " bars",
          ),
        )
        .join("") || "<p>Earlier saved edits will appear here.</p>"),
  );
}
async function previewRestore(i) {
  const item = (await store.history(p.id))[i];
  if (!item) return;
  const old = item.project;
  modal(
    "Preview saved edit",
    "<p>" +
      esc(old.name) +
      " · " +
      old.bars +
      " bars · " +
      old.bpm +
      " BPM</p><p>" +
      old.parts.map((x, j) => tracks[j] + " " + x.length).join(" · ") +
      "</p>" +
      button("listenRestore", "Play", "Listen") +
      button("applyRestore", "History", "Restore as copy") +
      button("recovery", "ChevronLeft", "Back"),
  );
  dialog.querySelector('[data-act="listenRestore"]').onclick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    audio.play(old, 0, old.bars * old.meter, 0, false, null, null);
  };
  dialog.querySelector('[data-act="applyRestore"]').onclick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    songs.push({ ...old, id: undefined, name: old.name + " · Recovered" });
    open(songs.length - 1);
  };
  dialog.addEventListener("close", () => audio.stop(), { once: true });
}
async function exportArchive(full) {
  pause();
  try {
    modal("Preparing export", "Including recordings and versions…");
    const data = await pack(
      full ? songs : [p],
      full ? presets : [],
      full ? prefs : {},
      full ? songs.indexOf(p) : 0,
      full,
    );
    const name = full
      ? "Cadence.cadencebackup"
      : p.name.replace(/[^a-z0-9 ._-]/gi, "_") + ".cadence";
    await deliver(name, data);
    dialog.close();
  } catch (e) {
    modal("Export interrupted", esc(e.message));
  }
}
async function restoreArchive(replace) {
  try {
    const { projects, patterns, current, full } = pending;
    const next = merge(songs, projects, replace),
      nextPatterns = merge(presets, patterns, replace);
    const nextPrefs = full ? preferences(pending.preferences) : prefs;
    const i = Math.max(0, next.indexOf(projects[current]));
    await commit({
      songs: next,
      patterns: nextPatterns,
      preferences: nextPrefs,
      current: i,
    });
    songs = next;
    presets = nextPatterns;
    prefs = nextPrefs;
    pending = null;
    open(i);
  } catch (e) {
    modal("Restore failed", esc(e.message));
  }
}
function manager() {
  modal(
    "Library",
    songs
      .map(
        (s, i) =>
          '<div class="project">' +
          button("open:" + i, "Music", esc(s.name), "Open project") +
          button("rename:" + i, "Pencil", "", "Rename") +
          button("clone:" + i, "Copy", "", "Duplicate project") +
          button("trash:" + i, "Trash2", "", "Move to trash") +
          "</div>",
      )
      .join("") +
      button("new", "Plus", "New project") +
      button("export", "Download", "Export current project") +
      button("backup", "Archive", "Back up library") +
      button("restoreFile", "FolderOpen", "Import project or backup") +
      button("recovery", "History", "Storage & recovery") +
      button("prefs", "Settings", "Tablet and audio settings") +
      (trash.length
        ? "<strong>Recently deleted</strong>" +
          trash
            .map((x, i) =>
              button("recover:" + i, "Undo2", esc(x.name), "Restore project"),
            )
            .join("")
        : ""),
  );
}
function checkpoint() {
  undo.push(structuredClone({ ...p, versions: [] }));
  if (undo.length > 50) undo.shift();
  redo = [];
}
function end() {
  return p.bars * p.meter;
}
const width = () => Math.min(4, p.bars - page) * p.meter;
const first = () => page * p.meter;
function active(track, t = beat) {
  return p.parts[track].find(
    (x) => x.t <= t + 0.0001 && x.t + x.d > t + 0.0001,
  );
}
function current() {
  return active(0);
}
function refresh() {
  save();
  if (playing) start(false);
  render();
}
function pause() {
  revision++;
  decoding = false;
  playing = false;
  playback(false);
  audio.stop();
}
async function start(withCount = true) {
  audio.init();
  const token = ++revision;
  if (original && !buffer) {
    audio.stop()
    playing=false
    decoding=true
    try {
      const decoded = await decode(p.recording);
      if (token !== revision) return;
      buffer = decoded;
    } catch (err) {
      if(token!==revision)return
      pause();
      render()
      modal("Playback failed", esc(err.message));
      return;
    }
  }
  decoding=false
  if (beat >= end() || (loop && (beat >= right || beat < left)))
    beat = loop ? left : 0;
  audio.play(
    p,
    beat,
    loop ? right : end(),
    withCount && count ? p.meter : 0,
    metro,
    original ? buffer : null,
    loop ? left : null,
  );
  playing = true;
  playback(true);
  const playButton=$('[data-act="play"]')
  if(playButton)playButton.innerHTML=icon("Pause")
}
function seek(b) {
  beat = Math.max(0, Math.min(end() - 0.001, b));
  page = 4 * Math.floor(beat / p.meter / 4);
  chosen = null;
  if (playing) start(false);
}
function open(i) {
  closeSession();
  workspace = "";
  trainer.release();
  pause();
  p = songs[i];
  original = false;
  buffer = null;
  ear = false;
  left = 0;
  right = Math.min(4 * p.meter, end());
  loop = false;
  seek(0);
  undo = [];
  redo = [];
  dialog.close();
  save();
  render();
}
function time(b) {
  return Math.floor(b / p.meter) + 1 + "." + (Math.floor(b % p.meter) + 1);
}
function visible(x) {
  return x.t < first() + width() && x.t + x.d > first();
}
function render() {
  const { timeline, study, editor } = workspaces({
    p,
    k,
    page,
    beat,
    low,
    snap,
    ear,
    chosen,
    clip,
    presets,
    visible,
    width,
    first,
    current,
    active,
  });
  if (workspace !== "score") releaseScore();
  const scrollTop = $("main")?.scrollTop ?? 0;
  const scroll = $(".scroll");
  const leftScroll = scroll?.scrollLeft || 0,
    topScroll = scroll?.scrollTop || 0;
  const step = width();
  app.style.setProperty("--zoom", prefs.zoom);
  app.style.setProperty("--panelHeight", prefs.height + "px");
  app.classList.toggle("collapsed", prefs.collapsed);
  app.classList.toggle("compact", prefs.compact);
  app.innerHTML = `<header><div class="brand">${icon("AudioLines")} Cadence</div><nav>${button("study", "BookOpen", "Study", "Study", !arr && !workspace)}${button("train", "CircleDot", "Train", "Train", workspace === "train")}${button("arrange", "PanelsTopLeft", "Arrange", "Arrange", arr && !workspace)}${button("score", "Music", "Sheet music", "Sheet music", workspace === "score")}${button("progress", "ChartNoAxesCombined", "Progress", "Progress", workspace === "progress")}</nav><div>${button("library", "Library", "Library")}${button("import", "Upload", "Import")}</div></header>
<main style="--beat:${100 / step}%;--bar:${(100 * p.meter) / step}%"><div class="spread heading"><div><button class="song" data-act="library">${esc(p.name)} ${icon("ChevronDown")}</button><div class="meta">${button("settings", "Music", names[p.key] + (p.minor ? " minor" : " major"))} <span>${p.meter}/4</span> • ${p.bars} bars ${p.recording ? button("source", "Headphones", original ? "Recording" : "Piano", "Toggle source", original) : ""}</div></div><div class="tools">${arr ? button("new", "Plus", "New") + button("duplicate", "CopyPlus", "Duplicate") + button("versions", "Layers", "Versions") + button("settings", "Settings2", "Project") : button("ear", "Ear", "Ear training", "Ear training", !!ear) + button("practice", "Target", "Practice") + button("arrange", "SquarePen", "Arrange song")}</div></div>
${workspace ? "" : songTools() + timeline() + '<div id="detail">' + (arr ? editor() : study()) + "</div>"}<div class="credit">${esc(p.credit || "Saved on this device")} ${p.parts.flat().some((x) => x.uncertain) ? " · Estimated passages marked ? · Select to correct" : ""}</div></main>
<footer><div>${button("count", "Timer", "Count-in", "Count-in", count)}${button("metro", "Activity", "Click", "Metronome", metro)}</div><div>${button("home", "SkipBack", "", "Return to start")}${button("play", decoding ? "Loader" : playing ? "Pause" : "Play", "", "Play or pause")}${button("loop", "Repeat2", "", "Loop selection", loop)}${button("bounds", "ScanLine", "Bars " + (1 + left / p.meter) + "–" + right / p.meter, "Loop range")}</div><div><strong id="pos">${time(beat)}</strong><label><input data-change="bpm" type=number min=20 max=300 value="${p.bpm}"> BPM</label></div></footer>`;
  $(".brand").insertAdjacentHTML(
    "beforeend",
    '<button id="saveStatus" title="Storage & recovery" data-act="recovery" aria-live="polite">' +
      stateLabel +
      "</button>",
  );
  if (workspace) {
    const main = $("main");
    const heading = $(".heading");
    heading.querySelector(".tools").innerHTML = button(
      "new",
      "Plus",
      "New project",
    );
    main.replaceChildren(heading);
    const panel = document.createElement("div");
    panel.id = "workspace";
    main.append(panel);
    panel.innerHTML =
      workspace === "score" ? scoreHTML(p) : trainer.html(workspace);
    showPracticeTimer();
    if (workspace === "score") mountScore(p, $("#pages"), beat);
    draw();
    return;
  }
  $("main").scrollTop = scrollTop;
  showPracticeTimer();
  plot($(".wave canvas"), p, first(), width());
  controls();
  $(".scroll")?.scrollTo(leftScroll, topScroll);
  draw();
}
function showPracticeTimer() {
  if (trainer.lesson() && workspace !== "progress") {
    $(".heading .tools").insertAdjacentHTML(
      "afterbegin",
      '<span id="timer"></span><button data-tr="finish">Log exercise</button>',
    );
  }
}
function draw() {
  if (workspace) {
    $("#pos").textContent = time(beat);
    if (workspace === "score") cursor(beat);
    return;
  }
  $(".cursor").style.left =
    "calc(var(--side) + (100% - var(--side)) * " +
    Math.max(0, (beat - first()) / width()) +
    ")";
  $("#pos").textContent = time(beat);
}
let last, lastChord;
function frame() {
  if (playing) {
    beat = Math.max(0, audio.position(prefs.delay));
    if (!loop && beat >= end()) {
      pause();
      beat = 0;
      page = 0;
      render();
    }
    if (workspace) {
      draw();
      requestAnimationFrame(frame);
      return;
    }
    if (beat < first() || beat >= first() + width()) {
      page = 4 * Math.floor(beat / p.meter / 4);
      render();
    }
    if (!arr && (last !== active(1) || lastChord !== active(0))) {
      last = active(1);
      lastChord = active(0);
      refreshStudy(p, lastChord, last, beat, ear);
    }
    draw();
  }
  requestAnimationFrame(frame);
}

function modal(heading, body, apply) {
  closeSession();
  dialog.innerHTML = `<form><div class="spread"><h2>${heading}</h2>${button("close", "X", "", "Close")}</div>${body}${apply ? '<button class="on">Save changes</button>' : ""}</form>`;
  dialog.showModal();
  dialog.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    if (apply) {
      if (apply() === false) return;
      dialog.close();
      refresh();
    }
  };
}
const field = (id, text, value, type = "number", attr = "") =>
  `<label>${text}<input id="${id}" value="${esc(value)}" type="${type}" ${type === "number" ? 'required step="any"' : ""} ${attr}></label>`;
const val = (id) => dialog.querySelector("#" + id).value;
const num = (id) => +val(id);
const opt = (key) => +dialog.querySelector('[data-change="' + key + '"]').value;
function edit(inserting = false) {
  if (!chosen) return;
  let x = chosen;
  if (inserting) chosen = null;
  modal(
    "Edit " + tracks[k],
    field(
      "pitch",
      "MIDI pitch · " + label(x.n),
      x.n,
      "number",
      "min=0 max=127",
    ) +
      field(
        "when",
        "Start beat (from zero)",
        x.t,
        "number",
        "min=0 max=" + (end() - 0.001),
      ) +
      field("len", "Length in beats", x.d, "number", "min=.001") +
      (k === 0
        ? "Chord quality" +
          select(
            "quality",
            Object.keys(types).map((x) => x || "Major"),
            Object.keys(types).indexOf(x.q),
          ) +
          "Inversion" +
          select("inv", ["Root", "First", "Second", "Third", "Fourth"], x.i)
        : ""),
    () => {
      checkpoint();
      if (inserting) p.parts[k].push(x);
      x.n = Math.round(num("pitch"));
      x.t = num("when");
      x.d = Math.min(end() - x.t, num("len"));
      x.uncertain = false;
      if (!k) {
        x.q = Object.keys(types)[opt("quality")];
        x.i = Math.min(types[x.q].length - 1, opt("inv"));
      }
      p.parts[k].sort((a, b) => a.t - b.t);
      seek(x.t);
      chosen = x;
      audio.preview(k ? [x.n] : tones(x), k);
    },
  );
}
function setup() {
  modal(
    "Project settings",
    field("name", "Name", p.name, "text", "required") +
      "Key" +
      select("key", names, p.key) +
      select("mode", ["Major", "Minor"], +p.minor) +
      field(
        "shift",
        "Transpose all pitched tracks (semitones)",
        0,
        "number",
        "min=-24 max=24",
      ),
    () => {
      const shift = Math.round(num("shift"));
      const next = { key: opt("key"), parts: structuredClone(p.parts) };
      if (!transpose(next, shift)) {
        $("#shift").setCustomValidity(
          "This shift moves notes outside the MIDI range.",
        );
        $("#shift").oninput = () => $("#shift").setCustomValidity("");
        $("#shift").reportValidity();
        return false;
      }
      checkpoint();
      p.parts = next.parts;
      chosen = null;
      p.key = next.key;
      p.name = val("name");
      p.minor = !!opt("mode");
      low += shift;
    },
  );
}
function changeTrack(j) {
  if(decoding)pause()
  arr = true;
  ear = false;
  original = false;
  k = j;
  chosen = null;
  let x = p.parts[k].find(visible);
  low = x ? x.n - 6 + (k === 3 ? 30 : 0) : k === 0 ? 44 : 55;
}
function history(from, to) {
  if (!from.length) return;
  to.push(structuredClone({ ...p, versions: [] }));
  Object.assign(p, from.pop(), { versions: p.versions });
  chosen = null;
  right = Math.min(end(), right);
  if (left >= right) left = 0;
  seek(Math.min(beat, end() - 0.01));
}
function action(id) {
  if (
    trainer.recording() &&
    [
      "study",
      "arrange",
      "progress",
      "score",
      "new",
      "library",
      "import",
      "train",
    ].includes(id)
  )
    trainer.finish();
  if (["study", "arrange", "new", "open"].includes(id.split(":")[0])) {
    trainer.release();
    workspace = "";
  }
  let [a, v] = id.split(":"),
    j = +v;
  switch (a) {
    case "close":
      closeSession();
      dialog.close();
      return;

    case "progress":
    case "score":
    case "train":
      trainer.release();
      pause();
      ear = false;
      arr = false;
      original = false;
      workspace = a;
      app.classList.remove("expanded");
      render();
      return;
    case "output":
      if (v === "Cadence") return exportArchive(false);
      output(p, v).catch((err) => modal("Export failed", esc(err.message)));
      return;
    case "appendChord":
    case "newHarmony": {
      const { chord, key, minor } = pendingChord;
      if (a === "newHarmony") {
        songs.push(blank());
        open(songs.length - 1);
        workspace = "train";
      }
      dialog.close();
      putChord(chord, key, minor, a === "newHarmony" ? 0 : end());
      return;
    }
    case "recovery":
      audio.stop();
      recovery();
      return;
    case "previewRestore":
      previewRestore(j);
      return;
    case "retry":
      save();
      dialog.close();
      return;
    case "draft":
      recoverDraft();
      return;
    case "discardDraft":
      store
        .checkpoint()
        .then(() => dialog.close())
        .catch((e) => modal("Storage error", esc(e.message)));
      return;
    case "purge":
      modal(
        "Empty trash?",
        "<p>All deleted projects and their recovery copies will be permanently removed.</p>",
        () => {
          trash = [];
        },
      );
      return;
    case "library":
      pause();
      render();
      manager();
      return;
    case "rename":
      modal(
        "Rename project",
        field("rename", "Name", songs[j].name, "text", "required"),
        () => {
          songs[j].name = val("rename");
          save(songs[j]);
        },
      );
      return;
    case "clone":
      songs.push({
        ...structuredClone(songs[j]),
        id: undefined,
        name: songs[j].name + " copy",
      });
      open(songs.length - 1);
      return;
    case "trash":
      trash.push(...songs.splice(j, 1));
      if (!songs.length) songs.push(blank());
      open(Math.max(0, songs.indexOf(p)));
      manager();
      return;
    case "recover":
      songs.push(...trash.splice(j, 1));
      open(songs.length - 1);
      return;
    case "export":
      exportArchive(false);
      return;
    case "backup":
      exportArchive(true);
      return;
    case "restoreFile":
      $("#archive").click();
      return;
    case "merge":
      restoreArchive(false);
      return;
    case "replace":
      restoreArchive(true);
      return;
    case "prefs":
      modal(
        "Tablet and audio",
        field(
          "delay",
          "Playhead delay (ms)",
          prefs.delay,
          "number",
          "min=0 max=500",
        ) +
          "Adjust until the playhead matches the audible click." +
          field(
            "height",
            "Editor height (px)",
            prefs.height,
            "number",
            "min=180 max=700",
          ) +
          "Analysis mode" +
          select("compact", ["Standard", "Low resource"], +prefs.compact),
        () => {
          prefs = preferences({
            ...prefs,
            delay: num("delay"),
            height: num("height"),
            compact: opt("compact"),
          });
        },
      );
      return;
    case "collapse":
      prefs.collapsed = !prefs.collapsed;
      break;
    case "zoomIn":
    case "zoomOut":
      prefs = preferences({
        ...prefs,
        zoom: prefs.zoom * (a === "zoomIn" ? 1.25 : 0.8),
      });
      break;
    case "expand":
      app.classList.toggle("expanded");
      break;
    case "cancel":
      controller?.abort();
      dialog.close();
      return;
    case "open":
      arr = false;
      open(j);
      return;
    case "new":
      songs.push(blank());
      arr = true;
      open(songs.length - 1);
      changeTrack(1);
      break;

    case "import":
      pause();
      render();
      modal(
        "Import",
        button("youtube", "Youtube", "YouTube") +
          button("local", "FileMusic", "Audio, MP4, MIDI or MusicXML") +
          button("restoreFile", "FolderOpen", "Project or backup"),
      );
      return;
    case "youtube":
      referenceForm();
      return;
    case "video":
      pause();
      render();
      openVideo(p.youtube).catch((e) => modal("Open YouTube", esc(e.message)));
      return;
    case "section":
      sectionEditor();
      return;
    case "marker":
      sectionEditor(j);
      return;
    case "jump":
      pause();
      loop = false;
      seek(p.sections[j].t);
      render();
      return;
    case "removeSection":
      checkpoint();
      p.sections.splice(j, 1);
      dialog.close();
      break;
    case "attach":
      $("#attachment").click();
      return;
    case "local":
      $("input[type=file]").click();
      return;
    case "source":
      if(decoding)pause()
      original = !original;
      break;
    case "study":
      app.classList.remove("expanded");
      arr = false;
      chosen = null;
      break;
    case "arrange":
      if (!p.versions.length)
        p.versions.push(
          structuredClone({ ...p, versions: [], recording: null }),
        );
      changeTrack(1);
      break;
    case "track":
      changeTrack(j);
      break;
    case "settings":
      setup();
      return;
    case "play":
      if (trainer.recording()) {
        trainer.finish();
        render();
        return;
      }
      if (playing||decoding) pause();
      else start();
      if (workspace === "score") {
        $('[data-act="play"]').innerHTML = icon(decoding ? "Loader" : playing ? "Pause" : "Play");
        return;
      }
      render();
      return;
    case "home":
      seek(loop ? left : 0);
      break;
    case "prev":
    case "next":
      pause();
      seek(
        Math.max(
          0,
          Math.min(
            4 * Math.floor((p.bars - 1) / 4),
            page + (a === "prev" ? -4 : 4),
          ),
        ) * p.meter,
      );
      break;
    case "count":
      count = !count;
      break;
    case "metro":
      metro = !metro;
      break;
    case "loop":
      loop = !loop;
      if (loop) seek(left);
      break;
    case "bounds":
      modal(
        "Loop range",
        field(
          "from",
          "Start bar",
          left / p.meter + 1,
          "number",
          "min=1 max=" + p.bars,
        ) +
          field(
            "to",
            "End bar (inclusive)",
            right / p.meter,
            "number",
            "min=1 max=" + p.bars,
          ),
        () => {
          left = (Math.floor(Math.min(num("from"), num("to"))) - 1) * p.meter;
          right = Math.floor(Math.max(num("from"), num("to"))) * p.meter;
          loop = true;
          seek(left);
        },
      );
      return;
    case "savePad":
    case "perform": {
      pause();
      trainer.release();
      render();
      const selection = a === "savePad" ? copyPhrase(p.parts[1], left, right) : null;
      modal("Perform", '<section class="performance-pads"></section>');
      performancePads = melodyPads(
        dialog.querySelector(".performance-pads"), p, selection, trainer.connect, save,
      );
      return;
    }
    case "guided": {
      pause();
      trainer.release();
      render();
      modal("Guided practice", '<section class="guided"></section>');
      guided = guidedPractice(
        dialog.querySelector(".guided"),
        p, left, right, prefs.delay, metro, trainer.connect,
      );
      return;
    }
    case "practice": {
      let key = left + "-" + right,
        g = p.goals[key] || {};
      modal(
        "Practice · bars " + (left / p.meter + 1) + "–" + right / p.meter,
        button("guided", "Piano", "Guided practice") +
          field("target", "Target BPM", g.target || p.bpm) +
          field("comfort", "Comfortable BPM", g.comfort || p.bpm) +
          field("note", "Practice note", g.note || "", "text") +
          button("bounds", "Repeat", "Change range"),
        () => {
          p.goals[key] = {
            target: num("target"),
            comfort: num("comfort"),
            note: val("note"),
          };
          loop = true;
          seek(left);
        },
      );
      return;
    }
    case "ear":
      if (ear) ear = false;
      else {
        modal(
          "Ear training",
          button("hide:0", "Ear", "Hide next chord") +
            button("hide:1", "Ear", "Hide phrase ending"),
        );
        return;
      }
      break;
    case "hide": {
      let x = j
        ? p.parts[1].filter(visible).at(-1)
        : p.parts[0].find((x) => x.t > beat);
      if (!x) {
        alert("Choose a passage with more notes.");
        return;
      }
      ear = { k: j, t: x.t };
      dialog.close();
      break;
    }
    case "mute":
    case "solo":
      original = false;
      p.mix[j][a] = !p.mix[j][a];
      break;
    case "glide":
      p.glide = !p.glide;
      break;
    case "up":
    case "down":
      low = Math.min(
        112,
        Math.max(k === 3 ? 30 : 0, low + (a === "up" ? 12 : -12)),
      );
      break;
    case "key":
    case "audition":
      audio.preview([j], a === "key" ? 1 : k);
      return;
    case "undo":
      history(undo, redo);
      break;
    case "redo":
      history(redo, undo);
      break;
    case "copy":
      if (chosen) {
        clip = { k, x: { ...chosen } };
        render();
      }
      return;
    case "paste":
      if (clip) {
        checkpoint();
        changeTrack(clip.k);
        chosen = { ...clip.x, t: Math.floor(beat / snap) * snap };
        chosen.d = Math.min(chosen.d, end() - chosen.t);
        p.parts[k].push(chosen);
        p.parts[k].sort((a, b) => a.t - b.t);
      }
      break;
    case "delete":
      if (chosen) {
        checkpoint();
        p.parts[k] = p.parts[k].filter((x) => x !== chosen);
        chosen = null;
      }
      break;
    case "edit":
      edit();
      return;
    case "duplicate": {
      checkpoint();
      const startBar = loop ? left : first(),
        finish = loop ? right : first() + width(),
        offset = duplicateSection(p, startBar, finish);
      loop = false;
      seek(offset);
      break;
    }
    case "versions":
      modal(
        "Compare versions",
        button("snapshot", "Save", "Save current version") +
          p.versions
            .map((x, i) =>
              button("restore:" + i, "Layers", "Version " + (i + 1)),
            )
            .join(""),
      );
      return;
    case "snapshot":
      p.versions.push(structuredClone({ ...p, versions: [], recording: null }));
      dialog.close();
      break;
    case "restore": {
      checkpoint();
      const { parts, style, key, minor, bars, sub, glide, swing } =
        structuredClone(p.versions[j]);
      Object.assign(p, { parts, style, key, minor, bars, sub, glide, swing });
      chosen = null;
      right = Math.min(right, end());
      if (left >= right) left = 0;
      seek(beat);
      dialog.close();
      break;
    }
    case "preset":
      modal(
        "Save drum pattern",
        field(
          "patternName",
          "Name",
          "Pattern " + (presets.length + 1),
          "text",
          "required",
        ),
        () =>
          presets.push({
            name: val("patternName"),
            notes: p.parts[2]
              .filter(visible)
              .map((x) => ({ ...x, t: x.t - first() })),
          }),
      );
      return;
  }
  refresh();
}
document.addEventListener("click", (e) => {
  const control = e.target.closest("[data-tr]");
  if (control) {
    trainer.run(control.dataset.tr, +control.dataset.i);
    return;
  }
  const b = e.target.closest("[data-act]");
  if (b) {
    e.preventDefault();
    action(b.dataset.act);
  }
});
app.onchange = (e) => {
  if (e.target.dataset.field)
    return trainer.field(e.target.dataset.field, +e.target.value);
  if (e.target.dataset.change === "editScore") {
    if (!e.target.value) return;
    const [track, i] = e.target.value.split("-").map(Number);
    pause();
    k = track;
    chosen = p.parts[k][i];
    edit();
    e.target.value = "";
    return;
  }
  if (!e.target.dataset.change) return;
  let [key, j] = e.target.dataset.change.split(":"),
    v = +e.target.value;
  checkpoint();
  switch (key) {
    case "split":
      p.split = Math.max(21, Math.min(108, Math.round(v)));
      break;
    case "pattern":
      if (v)
        p.parts[2] = p.parts[2]
          .filter((x) => !visible(x))
          .concat(
            presets[v - 1].notes
              .filter((x) => x.t < width())
              .map((x) => ({ ...x, t: x.t + first() })),
          );
      break;
    case "level":
      p.mix[j].level = v;
      break;
    case "bpm":
      p.bpm = Math.min(300, Math.max(20, v));
      break;
    case "snap":
      snap = 1 / 2 ** v;
      break;
    case "swing":
      p.swing = v * 10;
      break;
    default:
      p[key] = v;
  }
  refresh();
};
document.onkeydown = (e) => {
  if (
    dialog.open ||
    e.target.matches("input,select") ||
    (e.key === " " && e.target.matches("button:focus-visible"))
  )
    return;
  if (workspace && e.key !== " ") return;
  const a =
    e.ctrlKey || e.metaKey
      ? { c: "copy", v: "paste", z: "undo", y: "redo" }[e.key]
      : { " ": "play", Delete: "delete" }[e.key];
  if (a) {
    e.preventDefault();
    action(a);
  }
};
function xTime(e, el) {
  let rect = el.getBoundingClientRect();
  return first() + (width() * (e.clientX - rect.left)) / rect.width;
}
function drawNote(e) {
  if (e.target.closest("button,input,select")) return;
  let pitch = e.target.closest("[data-pitch]"),
    lane = e.target.closest(".lane"),
    el = e.target.closest("[data-note]");
  if (lane) {
    const j = Number(lane.dataset.lane),
      x = el && p.parts[j][+el.dataset.note];
    pause();
    seek(x ? x.t : xTime(e, lane));
    if (x) {
      if (arr) changeTrack(j);
      k = j;
      chosen = x;
      if (!ear) audio.preview(!j ? tones(x) : [x.n], k);
    }
    render();
    if (x && !arr && !ear) edit();
    return;
  }
  if (!pitch) return;
  let n = +pitch.dataset.pitch,
    step = k === 2 ? 0.25 : snap,
    t = Math.floor(xTime(e, pitch) / step) * step,
    part = p.parts[k];
  if (k === 2) {
    checkpoint();
    let x = part.find((x) => x.n === n && x.t === t);
    if (x?.accent) part.splice(part.indexOf(x), 1);
    else {
      if (x) x.accent = true;
      else part.push({ n, t, d: 0.25 });
      audio.preview([n], 2);
    }
    refresh();
    return;
  }
  if (!el) {
    chosen = {
      t,
      n,
      d: Math.min(end() - t, k ? Math.max(0.5, snap) : p.meter),
      ...(!k ? { q: "", i: 0 } : {}),
    };
    if (!k) {
      edit(true);
      return;
    }
    checkpoint();
    part.push(chosen);
    part.sort((a, b) => a.t - b.t);
    audio.preview(!k ? tones(chosen) : [n], k);
    refresh();
    return;
  }
  chosen = part[+el.dataset.note];
  let before = { ...chosen },
    resize = e.target.tagName === "SPAN",
    moving = false;
  el.setPointerCapture(e.pointerId);
  el.onpointermove = (ev) => {
    const delta =
      Math.round((xTime(ev, pitch) - xTime(e, pitch)) / step) * step;
    if (!moving) {
      if (
        delta === 0 &&
        Math.abs(ev.clientY - e.clientY) < pitch.offsetHeight / 2
      )
        return;
      checkpoint();
      moving = true;
    }
    if (resize)
      chosen.d = Math.min(end() - chosen.t, Math.max(step, before.d + delta));
    else {
      chosen.t = Math.min(end() - chosen.d, Math.max(0, before.t + delta));
      chosen.n = Math.max(
        0,
        Math.min(
          127,
          before.n - Math.round((ev.clientY - e.clientY) / pitch.offsetHeight),
        ),
      );
      el.style.transform =
        "translateY(" + (before.n - chosen.n) * pitch.offsetHeight + "px)";
    }
    el.style.left = ((chosen.t - first()) * 100) / width() + "%";
    el.style.width = (chosen.d * 100) / width() + "%";
  };
  el.onlostpointercapture = () => {
    part.sort((a, b) => a.t - b.t);
    audio.preview(!k ? tones(chosen) : [chosen.n], k);
    refresh();
  };
}
$("#attachment").onchange = $("input[type=file]").onchange = async (e) => {
  const attach = e.target.id === "attachment";
  const target = p;
  const file = e.target.files[0];
  if (!file) return;
  pause();
  e.target.value = "";
  const status = (text) => {
    const message = dialog.querySelector("#importProgress");
    if (message && dialog.open) message.textContent = text;
    else
      modal(
        "Importing",
        '<p id="importProgress" role="status">' +
          esc(text) +
          "</p>" +
          button("cancel", "X", "Cancel"),
      );
  };
  try {
    if (attach && !/\.(mp3|mp4|wav)$/i.test(file.name))
      throw Error("Choose a local MP3, WAV or MP4 recording.");
    status("Reading song…");
    const job = (controller = new AbortController());
    const song = await loadSong(file, status, job.signal, prefs.compact);
    job.signal.throwIfAborted();
    let i = songs.length;
    const updated = songs.slice();
    if (attach) {
      song.name = target.name;
      song.youtube = target.youtube;
      song.goals = target.goals;
      song.sections = target.sections?.filter(
        (x) => x.t < song.bars * song.meter,
      );
      if (!target.parts.some((part) => part.length) && !target.versions.length)
        i = songs.indexOf(target);
      else song.name += " · Analysis";
    }
    updated[i] = song;
    await commit({ songs: updated, current: i });
    songs = updated;
    arr = false;
    open(i);
  } catch (err) {
    if (err.name === "AbortError") return;
    modal("Import failed", esc(err.message));
  } finally {
    controller = null;
  }
};
render();
if (!initial.songs) save();
if (initial.draft)
  modal(
    "Recover interrupted take",
    "<p>" +
      esc(initial.draft.name) +
      "</p>" +
      button("draft", "History", "Recover take") +
      button("discardDraft", "Trash2", "Discard take"),
  );
frame();
if (!native && import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js");

function controls() {
  if (arr) {
    $(".editor .tools").insertAdjacentHTML(
      "beforeend",
      button("zoomOut", "ZoomOut", "", "Zoom out") +
        button("zoomIn", "ZoomIn", "", "Zoom in") +
        button(
          "expand",
          app.classList.contains("expanded") ? "Minimize" : "Maximize",
          "",
          "Full screen editor",
        ),
    );
  } else
    $(".study .spread").insertAdjacentHTML(
      "beforeend",
      button(
        "collapse",
        "Lightbulb",
        "Theory",
        "Toggle theory",
        !prefs.collapsed,
      ),
    );
  const ruler = $("[data-seek]");
  if (ruler && !ruler.querySelector(".boundary")) {
    for (const [side, value] of [
      ["left", left],
      ["right", right],
    ]) {
      if (value < first() || value > first() + width()) continue;
      const handle = document.createElement("button");
      handle.className = "boundary " + side;
      handle.title = side === "left" ? "Loop start" : "Loop end";
      handle.style.left = ((value - first()) * 100) / width() + "%";
      handle.onpointerdown = (e) => {
        e.preventDefault();
        pause();
        handle.setPointerCapture(e.pointerId);
        handle.onpointermove = (ev) => {
          const t = Math.max(
            0,
            Math.min(end(), Math.round(xTime(ev, ruler) * 4) / 4),
          );
          if (side === "left") left = Math.min(t, right - 0.25);
          else right = Math.max(t, left + 0.25);
          loop = true;
          handle.style.left =
            (((side === "left" ? left : right) - first()) * 100) / width() +
            "%";
        };
        handle.onlostpointercapture = () => {
          seek(left);
          render();
        };
      };
      ruler.append(handle);
    }
  }
}
$("#archive").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  try {
    pending = unpack(new Uint8Array(await file.arrayBuffer()));
    const conflicts = pending.projects.filter((x) =>
      songs.some((y) => y.name === x.name),
    ).length;
    modal(
      "Restore projects",
      "<p>" +
        pending.projects.length +
        " projects · " +
        conflicts +
        " matching names</p>" +
        button("merge", "Copy", "Import as copies") +
        (conflicts || pending.full
          ? button("replace", "Replace", "Replace matching names")
          : ""),
    );
  } catch (err) {
    modal("Restore failed", esc(err.message));
  }
};
if (native)
  document
    .querySelectorAll("input[type=file]")
    .forEach((x) => (x.accept = "*/*"));
dialog.addEventListener("close", () => {
  if (!dialog.open) closeSession();
  controller?.abort();
  pending = null;
});
window.cadenceBack = () => {
  if (dialog.open) {
    closeSession();
    controller?.abort();
    dialog.close();
    return true;
  }
  if (workspace) {
    action("study");
    return true;
  }
  if (app.classList.contains("expanded")) {
    action("expand");
    return true;
  }
  if (arr) {
    action("study");
    return true;
  }
  if (playing) {
    pause();
    render();
    return true;
  }
  return false;
};
function interrupt() {
  performancePads?.interrupt();
  guided?.interrupt();
  trainer.finish();
  if (playing || original) {
    pause();
    render();
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    interrupt();
    save();
  }
});
window.addEventListener("cadencepause", interrupt);
dialog.addEventListener("cancel", () => {
  closeSession();
  controller?.abort();
});
app.addEventListener(
  "click",
  (e) => {
    if (e.detail && e.target.closest(".keyboard button")) e.stopPropagation();
  },
  true,
);
const fingers = new Map();
let pinchStart = 0,
  initialZoom = 1;
function distance() {
  const [a, b] = fingers.values();
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
}
app.onpointerdown = (e) => {
  const piano = e.target.closest("[data-play]");
  if (piano) {
    e.preventDefault();
    piano.setPointerCapture(e.pointerId);
    const note = +piano.dataset.play;
    trainer.note(note, 96);
    piano.onlostpointercapture = () => trainer.note(note, 0);
    return;
  }
  const key = e.target.closest(".keyboard button");
  if (key) {
    audio.preview([+key.dataset.act.split(":")[1]], 1);
    return;
  }
  const ruler = e.target.closest("[data-seek],[data-wave]");
  if (ruler && !e.target.closest("button")) {
    pause();
    ruler.setPointerCapture(e.pointerId);
    const update = (ev) => {
      beat = Math.max(
        first(),
        Math.min(first() + width() - 0.001, xTime(ev, ruler)),
      );
      draw();
    };
    update(e);
    ruler.onpointermove = update;
    ruler.onlostpointercapture = () => {
      chosen = null;
      render();
    };
    return;
  }
  const pitch = e.target.closest(".pitch");
  if (
    !pitch ||
    e.pointerType !== "touch" ||
    e.target.closest("button,[data-note]")
  ) {
    drawNote(e);
    return;
  }
  fingers.set(e.pointerId, {
    x: e.clientX,
    y: e.clientY,
    startX: e.clientX,
    startY: e.clientY,
    target: pitch,
  });
  pitch.setPointerCapture(e.pointerId);
  if (fingers.size === 2) {
    pinchStart = distance();
    initialZoom = prefs.zoom;
    fingers.forEach((x) => (x.moved = true));
  }
};
app.onpointermove = (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  f.x = e.clientX;
  f.y = e.clientY;
  if (fingers.size === 2) {
    prefs = preferences({
      ...prefs,
      zoom: (initialZoom * distance()) / pinchStart,
    });
    app.style.setProperty("--zoom", prefs.zoom);
  } else if (!f.moved && Math.hypot(f.x - f.startX, f.y - f.startY) > 6)
    f.moved = true;
  if (f.moved && fingers.size === 1)
    $(".scroll")?.scrollBy(-e.movementX, -e.movementY);
};
app.onpointercancel = app.onpointerup = (e) => {
  const f = fingers.get(e.pointerId);
  if (!f) return;
  fingers.delete(e.pointerId);
  if (!f.moved && e.type === "pointerup")
    drawNote({ target: f.target, clientX: e.clientX });
  else if (!fingers.size) save();
};

function referenceForm(text = "") {
  const id = videoId(text);
  pause();
  modal(
    "YouTube song study",
    field(
      "link",
      "Video link",
      id ? "https://www.youtube.com/watch?v=" + id : text,
      "text",
      "required",
    ) +
      field("songTitle", "Song name", "", "text", 'placeholder="Optional"') +
      '<p>Save the video as a reference. Attach a local MP3, WAV or MP4 to study the chords and melody offline.</p><button class="on">Save reference</button>',
  );
  const form = dialog.querySelector("form");
  $("#link").oninput = () => $("#link").setCustomValidity("");
  form.onsubmit = (e) => {
    e.preventDefault();
    const youtube = videoId(val("link"));
    if (!youtube) {
      $("#link").setCustomValidity(
        "Enter a YouTube watch, Shorts or youtu.be link.",
      );
      $("#link").reportValidity();
      return;
    }
    let i = songs.findIndex((s) => s.youtube === youtube);
    if (i < 0) {
      i = songs.length;
      songs.push({
        ...blank(val("songTitle").trim() || "YouTube · " + youtube),
        youtube,
      });
    }
    arr = false;
    open(i);
  };
}
function songTools() {
  const video = p.youtube
    ? button("video", "Youtube", "Open YouTube") +
      (!p.recording ? button("attach", "Paperclip", "Attach recording") : "")
    : "";
  return (
    '<div class="songtools">' +
    (arr ? "" : button("perform", "LayoutGrid", "Perform") +
      button("savePad", "Plus", "Save to pad")) +
    video +
    button("section", "Flag", "Sections") +
    (p.sections || [])
      .map((x, i) =>
        button(
          "jump:" + i,
          "",
          x.name + " · " + time(x.t),
          "Jump to " + x.name,
        ),
      )
      .join("") +
    "</div>"
  );
}
function sectionEditor(i) {
  const marker = p.sections?.[i];
  const start = marker?.t ?? Math.floor(beat * 4) / 4;
  modal(
    "Section markers",
    select(
      "sectionName",
      sections,
      marker ? sections.indexOf(marker.name) : 0,
    ) +
      field(
        "sectionBeat",
        "Start beat (from zero)",
        start,
        "number",
        "min=0 max=" + (end() - 0.001),
      ) +
      (marker
        ? button("removeSection:" + i, "Trash2", "Delete marker")
        : (p.sections || [])
            .map((x, j) =>
              button("marker:" + j, "Pencil", x.name + " · " + time(x.t)),
            )
            .join("")),
    () => {
      checkpoint();
      p.sections ??= [];
      const item = {
        name: sections[opt("sectionName")],
        t: num("sectionBeat"),
      };
      if (marker) p.sections[i] = item;
      else p.sections.push(item);
      p.sections.sort((a, b) => a.t - b.t);
      seek(item.t);
    },
  );
}
receiveShares((text) => {
  if (!videoId(text)) return;
  if (dialog.open) {
    const later = () => setTimeout(() => referenceForm(text), 0);
    dialog.addEventListener("close", later, { once: true });
  } else referenceForm(text);
});

