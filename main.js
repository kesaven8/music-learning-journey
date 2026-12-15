import { practice } from "./practice.js";
import { scoreHTML, mountScore, cursor, output } from "./score.js";
import { pack, unpack, merge } from "./archive.js";
import { native, playback, deliver, preferences } from "./studio.js";
import { videoId, sections, roman, explain, plot } from "./song-study.js";
import { openVideo, receiveShares } from "./studio.js";
import { icons, createElement } from "lucide";
import {
  names,
  types,
  label,
  pc,
  title,
  tones,
  theory,
  tracks,
  kit,
  blank,
  library,
} from "./music.js";
import * as audio from "./audio.js";
import { decode, loadSong } from "./imports.js";
const $ = (s) => document.querySelector(s),
  app = $("#app"),
  dialog = $("dialog");
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const icon = (s) => (s ? createElement(icons[s]).outerHTML : "");
const button = (id, s = "", txt = "", tip = txt, active = false) =>
  `<button data-act="${id}" title="${tip}" aria-label="${tip}" class="${active ? "on" : ""}">${icon(s)}${txt}</button>`;
const select = (key, list, value) =>
  `<select aria-label="${key}" data-change="${key}">${list.map((x, i) => `<option value="${i}" ${i == value ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
const range = (n) => Array.from({ length: n }, (_, i) => i);
let db = await new Promise((resolve, reject) => {
  let r = indexedDB.open("cadence", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("studio");
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});
const read = (key) =>
  new Promise((resolve) => {
    let r = db.transaction("studio").objectStore("studio").get(key);
    r.onsuccess = () => resolve(r.result);
  });
let songs = (await read("songs")) || [0, 1, 2].map(library),
  index = (await read("current")) ?? +(localStorage.current || 0),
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
let presets = (await read("patterns")) || [];

let trash = (await read("trash")) || [],
  prefs = preferences(await read("preferences")),
  pending,
  controller,
  revision = 0;
let workspace = "";
const trainer = practice({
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
  take(song) {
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
function commit(data) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction("studio", "readwrite");
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(Error("Storage failed. Check available space."));
    try {
      for (const [key, value] of Object.entries(data))
        tx.objectStore("studio").put(value, key);
    } catch (err) {
      tx.abort();
      reject(err);
    }
  });
}
function save() {
  commit({
    songs,
    patterns: presets,
    current: songs.indexOf(p),
    trash,
    preferences: prefs,
  }).catch((e) => alert(e.message));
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
  playing = false;
  playback(false);
  audio.stop();
}
async function start(withCount = true) {
  audio.init();
  const token = ++revision;
  if (original && !buffer) {
    try {
      const decoded = await decode(p.recording);
      if (token !== revision) return;
      buffer = decoded;
    } catch (err) {
      pause();
      modal("Playback failed", esc(err.message));
      return;
    }
  }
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
}
function seek(b) {
  beat = Math.max(0, Math.min(end() - 0.001, b));
  page = 4 * Math.floor(beat / p.meter / 4);
  chosen = null;
  if (playing) start(false);
}
function open(i) {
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
const colors = ["#66decb", "#a7e780", "#ffab66", "#9cbbff"];
const iconsList = ["Piano", "Music2", "Drum", "AudioLines"];
function box(x) {
  return (
    "left:" +
    (100 * (Math.max(first(), x.t) - first())) / width() +
    "%;width:calc(" +
    (100 * (Math.min(first() + width(), x.t + x.d) - Math.max(first(), x.t))) /
      width() +
    "% - 2px)"
  );
}
function visible(x) {
  return x.t < first() + width() && x.t + x.d > first();
}
function timeline() {
  return `<section class="timeline"><div class="row ruler"><aside>${button("prev", "ChevronLeft", "", "Previous bars")}Bars ${page + 1}–${Math.min(p.bars, page + 4)}${button("next", "ChevronRight", "", "Next bars")}</aside><div class="lane" data-seek>${range(
    Math.ceil(width()),
  )
    .map(
      (i) =>
        `<small style="left:${(i * 100) / width()}%">${i % p.meter ? "·" : page + 1 + i / p.meter}</small>`,
    )
    .join("")}</div></div>${waveRow()}${tracks
    .map((name, j) => {
      let m = p.mix[j],
        notes = p.parts[j].filter(visible),
        min = Math.min(...notes.map((x) => x.n)),
        span = Math.max(6, Math.max(...notes.map((x) => x.n)) - min);
      return `<div class="row ${k === j ? "selected" : ""}" style="--c:${colors[j]}"><aside><button data-act="track:${j}">${icon(iconsList[j])}${name}</button>${button("mute:" + j, "", "M", "Mute " + name, m.mute)}${button("solo:" + j, "", "S", "Solo " + name, m.solo)}<input aria-label="${name} volume" type=range min=0 max=100 value=${m.level} data-change="level:${j}"></aside><div class="lane" data-lane="${j}">${notes.length ? notes.map((x) => (ear && x.t >= ear.t && j === ear.k ? "" : `<div data-note="${p.parts[j].indexOf(x)}" class="event ${j ? "mini" : ""} ${x === chosen ? "focus" : ""}" style="${box(x)};${j ? "top:" + (75 - (58 * (x.n - min)) / span) + "%;" + (x.uncertain ? "outline:1px dashed #ffb971" : "") : ""}">${j ? "" : title(x) + (x.uncertain ? " ?" : "") + "<small>" + roman(x, p.key) + "</small>"}</div>`)).join("") : `<button data-act="track:${j}" class="empty">＋ Add ${name.toLowerCase()}</button>`}</div></div>`;
    })
    .join("")}<div class="cursor"><i></i></div></section>`;
}
function study() {
  const c = current(),
    n = active(1),
    notes = c ? tones(c) : [],
    prev = p.parts[0][p.parts[0].indexOf(c) - 1];
  return `<section class="study"><div><div class="spread"><span class="eyebrow">LIVE KEYS</span><small><b>●</b> Chord &nbsp; <em>●</em> Melody</small></div><div class="keyboard">${range(
    36,
  )
    .map((i) => {
      let note = 48 + i,
        black = names[pc(note)].length > 1;
      return `<button data-act="key:${note}" style="--pos:${Math.floor(i / 12) * 7 + [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6][i % 12]}" class="${black ? "black" : ""} ${!ear && (n?.n === note ? "purple" : notes.includes(note) ? "mint" : "")}" aria-label="${label(note)}">${i % 12 ? "" : label(note)}</button>`;
    })
    .join(
      "",
    )}</div></div><div class="insight"><span class="eyebrow">${icon("Lightbulb")} Why does this work?</span>${
    ear
      ? `<h2>Find the hidden ${tracks[ear.k].toLowerCase()}</h2>${button("ear", "", "Reveal answer")}`
      : `<h2>${c ? title(c) : "Harmony"} <small>${notes.map((x) => names[pc(x)]).join(" · ")}</small></h2><p>${theory(
          c,
          n,
          prev,
          p.key,
          p.minor,
          p.parts[1].find((x) => x.t > beat),
        )} ${explain(p, c, n)}</p>`
  }</div></section>`;
}
function editor() {
  let part = p.parts[k],
    drums = k === 2,
    rows = drums ? 6 : 16,
    base = k === 3 ? low - 30 : low;
  let options =
    k === 0
      ? select(
          "style",
          ["Block chords", "Broken chords", "Syncopated"],
          p.style,
        )
      : drums
        ? `Swing ${select("swing", ["0%", "10%", "20%", "30%", "40%"], p.swing / 10)}${button("preset", "Save", "Save pattern")}${select("pattern", ["Load pattern", ...presets.map((x) => x.name)], 0)}`
        : k === 3
          ? select("sub", ["808", "Sub bass"], +!!p.sub) +
            button("glide", "", "Glide", "Glide", p.glide)
          : "";
  return `<section class="editor" style="--c:${colors[k]}"><div class="tools"><strong>${tracks[k]}</strong>${options}${!drums ? select("snap", ["1/4", "1/8", "1/16", "1/32"], Math.log2(1 / snap)) + button("down", "ChevronDown", "", "Lower octave") + button("up", "ChevronUp", "", "Higher octave") : ""}${button("undo", "Undo2", "", "Undo")}${button("redo", "Redo2", "", "Redo")}${chosen ? button("edit", "SlidersHorizontal", "Edit") + button("copy", "Copy", "", "Copy") + button("delete", "Trash2", "", "Delete") : ""}${clip ? button("paste", "ClipboardPaste", "", "Paste at playhead") : ""}</div><div class="scroll"><div class="roll" style="--steps:${width() * (drums ? 4 : 1 / snap)};--rows:${rows}">${range(
    rows,
  )
    .map((i) => {
      const n = drums ? i : base + rows - 1 - i;
      return `<div class="pitch" data-pitch="${n}"><button data-act="audition:${n}">${drums ? kit[i] : label(n)}</button>${
        k === 3
          ? p.parts[0]
              .filter((x) => visible(x) && pc(n) === pc(x.n))
              .map((x) => `<div class="root" style="${box(x)}"></div>`)
              .join("")
          : ""
      }${part.map((x, j) => (x.n === n && visible(x) ? `<div data-note="${j}" class="block ${chosen === x ? "focus" : ""} ${x.accent ? "accent" : ""}" style="${box(x)}">${drums ? (x.accent ? "!" : "") : k ? label(n) : title(x)}${!drums ? "<span></span>" : ""}</div>` : "")).join("")}</div>`;
    })
    .join(
      "",
    )}</div></div><small>${drums ? "Tap a step to cycle through hit, accent and off." : "Tap to add · Drag to move · Drag the right edge to resize · Select Edit for precise changes"}</small></section>`;
}
function render() {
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
${songTools()}${timeline()}<div id="detail">${arr ? editor() : study()}</div><div class="credit">${esc(p.credit || "Saved on this device")} ${p.parts.flat().some((x) => x.uncertain) ? " · Estimated passages marked ? · Select to correct" : ""}</div></main>
<footer><div>${button("count", "Timer", "Count-in", "Count-in", count)}${button("metro", "Activity", "Click", "Metronome", metro)}</div><div>${button("home", "SkipBack", "", "Return to start")}${button("play", playing ? "Pause" : "Play", "", "Play or pause")}${button("loop", "Repeat2", "", "Loop selection", loop)}${button("bounds", "ScanLine", "Bars " + (1 + left / p.meter) + "–" + right / p.meter, "Loop range")}</div><div><strong id="pos">${time(beat)}</strong><label><input data-change="bpm" type=number min=20 max=300 value="${p.bpm}"> BPM</label></div></footer>`;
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
      $("#detail").innerHTML = study();
      controls();
    }
    draw();
  }
  requestAnimationFrame(frame);
}

function modal(heading, body, apply) {
  dialog.innerHTML = `<form><div class="spread"><h2>${heading}</h2>${button("close", "X", "", "Close")}</div>${body}${apply ? '<button class="on">Save changes</button>' : ""}</form>`;
  dialog.showModal();
  dialog.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    if (apply) {
      apply();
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
function edit() {
  if (!chosen) return;
  let x = chosen;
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
          select("inv", ["Root", "First", "Second", "Third"], x.i)
        : ""),
    () => {
      checkpoint();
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
      checkpoint();
      p.name = val("name");
      let shift = Math.round(num("shift"));
      p.key = pc(opt("key") + shift);
      p.minor = !!opt("mode");
      for (let j of [0, 1, 3]) for (let x of p.parts[j]) x.n += shift;
      low += shift;
    },
  );
}
function changeTrack(j) {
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
    case "library":
      pause();
      render();
      manager();
      return;
    case "rename":
      modal(
        "Rename project",
        field("rename", "Name", songs[j].name, "text", "required"),
        () => (songs[j].name = val("rename")),
      );
      return;
    case "clone":
      songs.push({
        ...structuredClone(songs[j]),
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
      if (playing) pause();
      else start();
      if (workspace === "score") {
        $('[data-act="play"]').innerHTML = icon(playing ? "Pause" : "Play");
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
    case "practice": {
      let key = left + "-" + right,
        g = p.goals[key] || {};
      modal(
        "Practice · bars " + (left / p.meter + 1) + "–" + right / p.meter,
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
      if (chosen) clip = { k, x: { ...chosen } };
      return;
    case "paste":
      if (clip) {
        checkpoint();
        changeTrack(clip.k);
        chosen = { ...clip.x, t: Math.floor(beat / snap) * snap };
        p.parts[k].push(chosen);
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
        offset = end();
      p.parts.forEach((part) =>
        part.push(
          ...part
            .filter((x) => x.t >= startBar && x.t < finish)
            .map((x) => ({ ...x, t: x.t + offset - startBar })),
        ),
      );
      p.bars += (finish - startBar) / p.meter;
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
  if (dialog.open || e.target.matches("input,select")) return;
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
  checkpoint();
  if (k === 2) {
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
    part.push(chosen);
    part.sort((a, b) => a.t - b.t);
    audio.preview(!k ? tones(chosen) : [n], k);
    refresh();
    if (!k) edit();
    return;
  }
  chosen = part[+el.dataset.note];
  let before = { ...chosen },
    resize = e.target.tagName === "SPAN";
  el.setPointerCapture(e.pointerId);
  el.onpointermove = (ev) => {
    const delta =
      Math.round((xTime(ev, pitch) - xTime(e, pitch)) / step) * step;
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
    modal("Importing", esc(text) + button("cancel", "X", "Cancel"));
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
    console.error(err);
    modal("Import failed", esc(err.message));
  }
};
render();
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
  if (ruler) {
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
  pending = null;
});
window.cadenceBack = () => {
  if (dialog.open) {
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
  trainer.finish();
  if (playing || original) {
    pause();
    render();
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) interrupt();
});
window.addEventListener("cadencepause", interrupt);
dialog.addEventListener("cancel", () => controller?.abort());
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
function waveRow() {
  if (!p.peaks) return "";
  return '<div class="row wave"><aside>Waveform · beats</aside><div class="lane" data-wave><canvas width="1600" height="96"></canvas></div></div>';
}
receiveShares((text) => {
  if (!videoId(text)) return;
  if (dialog.open) {
    const later = () => setTimeout(() => referenceForm(text), 0);
    dialog.addEventListener("close", later, { once: true });
  } else referenceForm(text);
});
