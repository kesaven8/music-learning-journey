import { button, select, icon, range } from "./ui.js";
import {
  pc,
  kit,
  tracks,
  title,
  label,
  tones,
  names,
  theory,
} from "../theory/music.js";
import { roman, explain } from "../theory/song-study.js";

function explanation(p, c, n, beat, ear) {
  const notes = c ? tones(c) : [];
  const prev = p.parts[0][p.parts[0].indexOf(c) - 1];
  return `<span class="eyebrow">${icon("Lightbulb")} Why does this work?</span>${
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
  }`;
}
export function refreshStudy(p, c, n, beat, ear) {
  const keys = document.querySelectorAll(".study .keyboard button");
  const notes = c ? tones(c) : [];
  keys.forEach((key, i) => {
    key.classList.toggle(
      "mint",
      !ear && notes.includes(i + 48) && n?.n !== i + 48,
    );
    key.classList.toggle("purple", !ear && n?.n === i + 48);
  });
  document.querySelector(".study .insight").innerHTML = explanation(
    p,
    c,
    n,
    beat,
    ear,
  );
}
export function workspaces({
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
}) {
  const colors = ["#66decb", "#a7e780", "#ffab66", "#9cbbff"];
  const iconsList = ["Piano", "Music2", "Drum", "AudioLines"];
  function box(x) {
    return (
      "left:" +
      (100 * (Math.max(first(), x.t) - first())) / width() +
      "%;width:calc(" +
      (100 *
        (Math.min(first() + width(), x.t + x.d) - Math.max(first(), x.t))) /
        width() +
      "% - 2px)"
    );
  }

  function waveRow() {
    if (!p.peaks) return "";
    return '<div class="row wave"><aside>Waveform · beats</aside><div class="lane" data-wave><canvas width="1600" height="96"></canvas></div></div>';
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
      notes = c ? tones(c) : [];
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
      )}</div></div><div class="insight">${explanation(p, c, n, beat, ear)}</div></section>`;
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

  return { timeline, study, editor };
}
