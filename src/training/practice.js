import { pc, names, label, types, tones, title } from "../theory/music.js";
import { playKey, preview } from "../audio/audio.js";
import { connectMidi, midiName } from "../midi/studio.js";

export const fifths = Array.from({ length: 12 }, (_, i) => (i * 7) % 12);
const scales = {
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10],
  "Major pentatonic": [0, 2, 4, 7, 9],
  "Minor pentatonic": [0, 3, 5, 7, 10],
  Blues: [0, 3, 5, 6, 7, 10],
  Dorian: [0, 2, 3, 5, 7, 9, 10],
  Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11],
  Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Locrian: [0, 1, 3, 5, 6, 8, 10],
};
const roles = [
  "Home",
  "Predominant",
  "Tonic color",
  "Predominant",
  "Dominant",
  "Relative minor",
  "Leading tone",
];
const minorRoles = [
  "Home",
  "Predominant",
  "Relative major",
  "Predominant",
  "Minor dominant",
  "Submediant",
  "Subtonic",
];
const numeral = ["I", "II", "III", "IV", "V", "VI", "VII"];
const seq = (n) => Array.from({ length: n }, (_, i) => i);
const option = (list, sel) =>
  list
    .map(
      (x, i) =>
        '<option value="' +
        i +
        '" ' +
        (sel === i ? "selected" : "") +
        ">" +
        x +
        "</option>",
    )
    .join("");
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function palette(key, minor, size) {
  const scale = minor ? scales.Minor : scales.Major;
  return scale.map((step, i) => {
    const intervals = seq(size).map((j) => {
      const pos = i + 2 * j;
      return scale[pos % 7] + 12 * Math.floor(pos / 7) - step;
    });
    const q = Object.keys(types).find(
      (x) => String(types[x]) === String(intervals),
    );
    return { n: 48 + pc(key + step), q, i: 0 };
  });
}
function identify(notes) {
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  const classes = [...new Set(sorted.map(pc))];
  if (classes.length < 3) return "";
  for (const root of classes)
    for (const [q, intervals] of Object.entries(types)) {
      if (
        intervals.length !== classes.length ||
        !intervals.every((x) => classes.includes(pc(root + x)))
      )
        continue;
      const index = intervals.findIndex((x) => pc(x + root) === classes[0]);
      return (
        names[root] +
        q +
        (index
          ? " / " + names[classes[0]] + " · inversion " + index
          : " · root position")
      );
    }
  return "";
}
function date(d = new Date()) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
}
const percent = (events) =>
  events.length
    ? Math.round((events.filter((e) => e.ok).length * 100) / events.length) +
      "%"
    : "—";
const modules = [
  "Chord quality",
  "Interval",
  "Inversion",
  "Scale",
  "Function",
  "Voice leading",
  "Secondary dominant",
  "Borrowed chord",
  "Modal interchange",
  "Modulation",
  "Substitution",
  "Extension",
  "Transpose",
  "Transcription",
  "Timing",
  "Play the chord",
];
const plan = [
  "Scale work",
  "Circle of Fifths",
  "Ear training",
  "Harmony",
  "Song study",
  "Improvisation",
];
const patterns = [
  "Major",
  "Minor",
  "Diminished",
  "Dominant 7",
  "Minor 7",
  "Major 7",
];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const intervalLabels = [
  "Unison",
  "Minor second",
  "Major second",
  "Minor third",
  "Major third",
  "Fourth",
  "Tritone",
  "Fifth",
  "Minor sixth",
  "Major sixth",
  "Minor seventh",
  "Major seventh",
  "Octave",
];
export function practice(api) {
  let key = 0,
    minor = false,
    degree = 0,
    size = 3,
    inversion = 0,
    scale = 0,
    octave = 4,
    mode = "lab",
    skill = 0,
    question,
    device = "Connect MIDI",
    take,
    recording,
    clock,
    lesson,
    feedback = "",
    chosenKey = false;
  const held = new Map();
  const log = () => (api.settings().history ??= []);
  function add(type, ok, extra = {}) {
    log().push({ day: date(), type, key, minor, ok, ...extra });
    api.save();
  }
  function chords() {
    return palette(key, minor, size);
  }
  function selected() {
    return { ...chords()[degree], i: inversion };
  }
  function wheel(progress = false) {
    const stats = log();
    const segments = fifths
      .map((root, i) => {
        const angle = (i * Math.PI) / 6;
        return [false, true]
          .map((m) => {
            const n = pc(root + (m ? 9 : 0)),
              r = m ? 29 : 43;
            const set = stats.filter(
              (e) => e.key === n && e.minor === m && typeof e.ok === "boolean",
            );
            const mastery =
              set.length >= 5 &&
              set.filter((e) => e.ok).length / set.length >= 0.8;
            const style =
              "left:" +
              (50 + r * Math.sin(angle)) +
              "%;top:" +
              (50 - r * Math.cos(angle)) +
              "%";
            const active = minor === m && n === key;
            return (
              '<button title="' +
              (progress
                ? percent(set) + " · " + set.length + " attempts"
                : names[n] + (m ? " minor" : " major")) +
              '" data-tr="key" data-i="' +
              (n + (m ? 12 : 0)) +
              '" style="' +
              style +
              '" class="' +
              (m ? "relative " : "") +
              (progress
                ? mastery
                  ? "mastered"
                  : set.length
                    ? "working"
                    : ""
                : active
                  ? "active"
                  : pc(key - n) === 7 || pc(n - key) === 7
                    ? "near"
                    : "") +
              '">' +
              names[n] +
              (m ? "m" : "") +
              "</button>"
            );
          })
          .join("");
      })
      .join("");
    return (
      '<div class="wheel">' +
      segments +
      "<div><strong>" +
      names[key] +
      (minor ? "m" : "") +
      "</strong><small>" +
      (minor ? "Relative major" : "Relative minor") +
      " · " +
      names[pc(key + (minor ? 3 : 9))] +
      (minor ? "" : "m") +
      "</small></div></div>"
    );
  }
  function keyboard() {
    const keys = Object.values(scales)[scale],
      c = tones(selected()).map(pc);
    return (
      '<div class="keyboard labkeys">' +
      seq(36)
        .map((i) => {
          const n = octave * 12 + i,
            black = names[pc(n)].length > 1,
            inside = keys.includes(pc(n - key));
          const pos =
            Math.floor(i / 12) * 7 +
            [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6][i % 12];
          const color =
            mode === "drill"
              ? ""
              : c.includes(pc(n))
                ? "mint"
                : inside
                  ? "scale"
                  : "";
          return (
            '<button data-play="' +
            n +
            '" aria-label="' +
            label(n) +
            '" class="' +
            (black ? "black " : "") +
            color +
            '" style="--pos:' +
            pos +
            '">' +
            (black ? "" : label(n)) +
            "</button>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  function lab() {
    const c = selected(),
      notes = tones(c);
    const fingers = ["1–3–5", "1–2–5", "1–3–5"];
    return (
      '<div class="labgrid">' +
      wheel() +
      '<div class="harmony"><div class="spread"><h2>' +
      names[key] +
      (minor ? " minor" : " major") +
      '</h2><select aria-label="Chord size" data-field="size">' +
      option(["Triads", "Sevenths", "Ninths"], size - 3) +
      '</select></div><div class="degrees">' +
      chords()
        .map((item, i) => {
          let number =
            types[item.q][1] === 3 ? numeral[i].toLowerCase() : numeral[i];
          if (types[item.q][2] === 6) number += "°";
          return (
            '<button data-tr="degree" data-i="' +
            i +
            '" class="' +
            (degree === i ? "on" : "") +
            '"><small>' +
            number +
            "</small>" +
            title(item) +
            "</button>"
          );
        })
        .join("") +
      "</div><h2>" +
      title(c) +
      " <small>" +
      (minor ? minorRoles : roles)[degree] +
      "</small></h2><p>" +
      notes.map(label).join(" · ") +
      " &nbsp; Right hand · " +
      (size === 3 ? fingers[inversion] : size === 4 ? "1–2–3–5" : "1–2–3–4–5") +
      '</p><div class="tools"><select aria-label="Inversion" data-field="inv">' +
      option(
        [
          "Root position",
          "1st inversion",
          "2nd inversion",
          "3rd inversion",
          "4th inversion",
        ].slice(0, size),
        inversion,
      ) +
      '</select><button data-tr="hear">Listen</button><button class="on" data-tr="insert">Add to Arrange</button></div><p>Insert at beat ' +
      (api.beat() + 1).toFixed(2) +
      " of " +
      escape(api.song().name) +
      ". Each chord lasts up to one bar.</p></div></div>"
    );
  }
  function quiz() {
    const q = question;
    return (
      '<div class="quiz"><div class="tools"><select aria-label="Exercise" data-field="skill">' +
      option(modules, skill) +
      '</select><button data-tr="next">New question</button><button data-tr="weak">Train weakest skill</button></div>' +
      (q
        ? "<h2>" +
          escape(q.prompt) +
          '</h2><div class="tools">' +
          (q.notes
            ? '<button class="on" data-tr="replay">Listen</button>'
            : "") +
          q.options
            .map(
              (x, i) =>
                '<button data-tr="answer" data-i="' +
                i +
                '" ' +
                (q.done ? "disabled" : "") +
                ">" +
                x +
                "</button>",
            )
            .join("") +
          '</div><p aria-live="polite">' +
          escape(q.message || "") +
          "</p>"
        : "<p>Choose a skill and start a question.</p>") +
      "</div>"
    );
  }
  function generate() {
    const song = api.song(),
      root = 48 + key;
    const recent = log()
      .filter((e) => e.type === modules[skill])
      .slice(-8);
    const advanced = recent.filter((e) => e.ok).length >= 5;
    const degreeIndex = pick(seq(7)),
      triads = palette(key, minor, 3),
      triad = triads[degreeIndex];
    let options = names,
      answer,
      prompt,
      notes,
      reason = "",
      series = false,
      listenSource = false;
    const tonic = names[key],
      v = pc(key + 7);
    switch (skill) {
      case 0: {
        options = patterns.slice(0, advanced ? 6 : 3);
        answer = pick(seq(options.length));
        notes = types[["", "m", "dim", "7", "m7", "maj7"][answer]].map(
          (x) => root + x,
        );
        prompt = "Identify the chord quality.";
        break;
      }
      case 1:
        options = intervalLabels.slice(0, advanced ? 13 : 8);
        answer = pick(seq(options.length));
        notes = [root, root + answer];
        series = true;
        prompt = "Identify the ascending interval.";
        break;
      case 2:
        options = ["Root position", "First inversion", "Second inversion"];
        answer = pick(seq(3));
        notes = tones({ ...triad, i: answer });
        prompt = "Which inversion of " + title(triad) + " do you hear?";
        break;
      case 3:
        options = Object.keys(scales).slice(0, advanced ? 10 : 5);
        answer = pick(seq(options.length));
        notes = [...scales[options[answer]], 12].map((x) => root + x);
        series = true;
        prompt = "Which scale do you hear?";
        break;
      case 4:
        options = numeral;
        answer = degreeIndex;
        notes = tones(triad);
        prompt =
          "Which scale degree is the root? Key of " +
          tonic +
          (minor ? " minor" : " major");
        reason = title(triad) + " · " + (minor ? minorRoles : roles)[answer];
        break;
      case 5:
        options = ["Root position", "First inversion", "Second inversion"];
        {
          const first = tones(triads[0]),
            target = triads[pick([3, 4, 5])];
          const distances = seq(3).map((i) =>
            tones({ ...target, i }).reduce(
              (s, x, j) => s + Math.abs(first[j] - x),
              0,
            ),
          );
          answer = distances.indexOf(Math.min(...distances));
          prompt =
            "From " +
            first.map(label).join(" · ") +
            ", which upward inversion of " +
            title(target) +
            " starting at " +
            label(target.n) +
            " moves least?";
          reason = "Total motion in semitones · " + distances.join(", ");
          break;
        }
      case 6:
        answer = pc(v + 7);
        prompt = "What is the root of V7/V in " + tonic + "?";
        reason = "A fifth above " + names[v] + ".";
        break;
      case 7:
        options = ["Major", "Minor", "Diminished"];
        answer = 1;
        prompt =
          "What quality does IV take when borrowed from parallel natural minor?";
        reason = names[pc(key + 5)] + "m in " + tonic + " major.";
        break;
      case 8:
        answer = pc(key + 10);
        prompt =
          "Find the root of ♭VII borrowed from " + tonic + " Mixolydian.";
        break;
      case 9:
        answer = minor ? pc(key + 3) : pc(key + 9);
        prompt =
          "Which tonic shares the key signature of " +
          tonic +
          (minor ? " minor?" : " major?");
        break;
      case 10:
        answer = pc(v + 6);
        prompt = "Find the tritone substitute root for " + names[v] + "7.";
        reason = "Six semitones from the dominant.";
        break;
      case 11:
        answer = pc(key + 2);
        prompt = "Which note supplies the natural ninth of " + tonic + "?";
        break;
      case 12: {
        const shift = pick([2, 3, 5, 7, -2]);
        answer = pc(triad.n + shift);
        prompt =
          "Transpose the root of " +
          title(triad) +
          " by " +
          shift +
          " semitones.";
        break;
      }
      case 13: {
        const note =
          song.parts[1].find((x) => x.t >= api.beat()) || song.parts[1][0];
        if (!note) {
          question = {
            prompt: "Choose a song containing melody notes.",
            options: [],
          };
          return;
        }
        answer = pc(note.n);
        notes = [note.n];
        listenSource = note;
        prompt = "Name this melody pitch from " + song.name + ".";
        break;
      }
      case 14:
        options = [];
        notes = [];
        prompt =
          "Press Listen, then tap any piano key on each click for eight beats.";
        break;
      case 15: {
        const target = advanced ? palette(key, minor, 4)[degreeIndex] : triad;
        question = {
          prompt: "Play " + title(target) + " together in any inversion.",
          options: [],
          expected: tones(target).map(pc),
        };
        return;
      }
    }
    question = { prompt, answer, notes, options, series, reason, listenSource };
  }
  let timers = [],
    clickStart,
    tries = 0;
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
    clickStart = null;
  }
  function listen() {
    clearTimers();
    if (skill === 14) {
      tries = 0;
      clickStart = performance.now() + 500;
      for (let i = 0; i < 8; i++)
        timers.push(
          setTimeout(
            () => preview([84], 4),
            500 + (i * 60000) / api.song().bpm,
          ),
        );
      return;
    }
    if (question.listenSource && api.song().recording) {
      api.excerpt(question.listenSource);
      return;
    }
    if (question.series)
      question.notes.forEach((n, i) =>
        timers.push(setTimeout(() => preview([n], 1), i * 420)),
      );
    else preview(question.notes, 1);
  }
  function answer(i) {
    if (question.done || question.answer == null) return;
    const ok = i === question.answer;
    question.done = true;
    question.message =
      (ok ? "Correct. " : "Answer · ") +
      question.options[question.answer] +
      ". " +
      question.reason;
    add(modules[skill], ok);
    api.render();
  }
  function timing() {
    if (clickStart == null) return;
    const delta = Math.round(
      performance.now() - clickStart - (tries * 60000) / api.song().bpm,
    );
    add("Timing", Math.abs(delta) <= 100, { delta });
    question.message =
      ++tries +
      "/8 · " +
      Math.abs(delta) +
      " ms " +
      (delta < 0 ? "early" : "late");
    document.querySelector(".quiz p").textContent = question.message;
    if (tries === 8) clickStart = null;
  }
  function weakest() {
    const scores = modules.map((type) => {
      const a = log()
        .filter((e) => e.type === type)
        .slice(-12);
      return (a.filter((x) => x.ok).length + 1) / (a.length + 2);
    });
    return scores.indexOf(Math.min(...scores));
  }
  function progress() {
    const events = log(),
      today = events.filter((x) => x.day === date()),
      dates = new Set(events.map((x) => x.day));
    let streak = 0,
      day = new Date();
    if (!dates.has(date(day))) day.setDate(day.getDate() - 1);
    while (dates.has(date(day))) {
      streak++;
      day.setDate(day.getDate() - 1);
    }
    const weak = weakest(),
      durations = [5, 5, 5, 10, 10, 10];
    if (events.some((x) => typeof x.ok === "boolean")) {
      durations[weak < 5 || weak === 13 ? 2 : 3] += 5;
      durations[5] -= 5;
    }
    const daily = plan
      .map((name, i) => {
        const done = today.some((e) => e.task === i);
        return (
          '<button data-tr="task" data-i="' +
          i +
          '" class="' +
          (done ? "on" : "") +
          '"><span>' +
          (done ? "✓ " : "") +
          name +
          "</span>" +
          durations[i] +
          " min</button>"
        );
      })
      .join("");
    const stats = modules.map((type) => [
      type,
      events.filter((x) => x.type === type),
    ]);
    const mastered = seq(24).filter((i) => {
      const a = events.filter(
        (x) =>
          x.key === i % 12 && x.minor === i >= 12 && typeof x.ok === "boolean",
      );
      return a.length >= 5 && a.filter((x) => x.ok).length / a.length >= 0.8;
    }).length;
    return (
      '<div class="labgrid"><div><h2>Key mastery · ' +
      mastered +
      "/24</h2>" +
      wheel(true) +
      '<small>Green · 80% or higher across at least five answers. Amber · in progress.</small></div><div class="daily"><h2>Today · 45 minutes</h2><p>' +
      streak +
      " day streak · Suggested focus · " +
      modules[weak] +
      "</p>" +
      daily +
      '<p id="timer"></p><button data-tr="finish">Log current exercise</button></div></div><h2>Accuracy</h2><div class="metrics">' +
      stats
        .map(
          ([name, a], i) =>
            '<button data-tr="skill" data-i="' +
            i +
            '">' +
            name +
            " · " +
            percent(a) +
            " (" +
            a.length +
            ")</button>",
        )
        .join("") +
      '</div><h2>Repertoire</h2><div class="metrics">' +
      api
        .songs()
        .map(
          (song, i) =>
            '<button data-tr="learned" data-i="' +
            i +
            '">' +
            (song.learned ? "✓ " : "") +
            escape(song.name) +
            " · " +
            (Math.max(
              0,
              ...Object.values(song.goals).map((g) => +g.comfort || 0),
            ) || "—") +
            " BPM</button>",
        )
        .join("") +
      "</div><h2>Practice history</h2>" +
      events
        .slice(-20)
        .reverse()
        .map(
          (x) =>
            "<p>" +
            escape(x.day) +
            " · " +
            escape(x.type) +
            " · " +
            names[x.key] +
            (x.minor ? "m" : "") +
            " " +
            (x.ok == null ? "" : x.ok ? "✓" : "Retry") +
            "</p>",
        )
        .join("")
    );
  }
  function html(view) {
    if (!chosenKey) {
      key = api.song().key;
      minor = api.song().minor;
      scale = +minor;
      chosenKey = true;
    }
    return (
      '<section class="training">' +
      (view === "progress"
        ? progress()
        : '<div class="tools"><button data-tr="lab" class="' +
          (mode === "lab" ? "on" : "") +
          '">Circle of Fifths</button><button data-tr="drill" class="' +
          (mode === "drill" ? "on" : "") +
          '">Ear & harmony</button><button data-tr="midi">' +
          escape(midiName() || device) +
          '</button><button data-tr="record" class="' +
          (recording ? "rec" : "") +
          '">' +
          (recording ? "Stop & save take" : "Record take") +
          "</button>" +
          (!recording && api.song().parts[0].length
            ? '<button data-tr="backing">Record over chords</button>'
            : "") +
          "</div>" +
          (mode === "lab" ? lab() : quiz()) +
          '<div class="spread"><div class="tools"><button data-tr="down">−</button><button data-tr="up">+</button>' +
          (mode === "lab"
            ? '<select data-field="scale" aria-label="Scale">' +
              option(Object.keys(scales), scale) +
              "</select><small>Teal · chord &nbsp; Green · scale</small>"
            : "") +
          '</div><strong id="heard">' +
          escape(feedback) +
          "</strong></div>" +
          keyboard()) +
      "</section>"
    );
  }
  let draftTimer;
  function saveDraft() {
    if (!recording || !take.parts[1].length) return;
    const elapsed = Math.max(
      0,
      ((performance.now() - clock) * take.bpm) / 60000,
    );
    const draft = structuredClone(take);
    draft.performance = true;
    draft.bars = Math.max(take.bars, Math.ceil((elapsed + 0.25) / take.meter));
    for (const x of draft.parts[1])
      if (held.get(x.n)?.event?.t === x.t) x.d = Math.max(0.06, elapsed - x.t);
    api.checkpoint(draft);
  }
  function note(n, velocity) {
    if (!velocity) {
      const x = held.get(n);
      if (!x) return;
      x.end();
      held.delete(n);
      if (x.event)
        x.event.d = Math.max(
          0.06,
          ((performance.now() - x.time) * take.bpm) / 60000,
        );
      document
        .querySelector('[data-play="' + n + '"]')
        ?.classList.remove("held");
      return;
    }
    note(n, 0);
    const time = performance.now(),
      x = { time, end: playKey(n, velocity / 127) };
    if (recording) {
      clock ??= time;
      x.event = {
        n,
        t: Math.max(0, ((time - clock) * take.bpm) / 60000),
        d: 0.25,
        velocity: velocity / 127,
      };
      take.parts[1].push(x.event);
      if (take.parts[1].length === 1) {
        saveDraft();
        draftTimer = setInterval(saveDraft, 3000);
      }
    }
    held.set(n, x);
    if (mode === "drill" && skill === 15 && !question.done) {
      const expected = question.expected,
        classes = new Set([...held.keys()].map(pc));
      const wrong = [...classes].filter((x) => !expected.includes(x));
      const correct = !wrong.length && classes.size === expected.length;
      if (wrong.length || correct) {
        question.done = true;
        add("Play the chord", correct);
        question.message = correct
          ? "Correct · " + identify([...held.keys()])
          : "Check " +
            wrong.map((x) => names[x]).join(", ") +
            ". Target tones · " +
            expected.map((x) => names[x]).join(", ");
        document.querySelector(".quiz p").textContent = question.message;
      }
    }
    if (mode === "drill" && skill === 14) timing();
    const c = selected(),
      rel = pc(n - c.n);
    const hint = tones(c).map(pc).includes(pc(n))
      ? "Chord tone"
      : rel === 2
        ? "Ninth"
        : rel === 5
          ? "Eleventh"
          : rel === 9
            ? "Thirteenth"
            : Object.values(scales)[scale].includes(pc(n - key))
              ? "Scale tone"
              : "Chromatic tension";
    feedback =
      (identify([...held.keys()]) || label(n) + " · " + hint) +
      " · velocity " +
      velocity;
    const target = document.querySelector("#heard");
    if (target) target.textContent = feedback;
    document.querySelector('[data-play="' + n + '"]')?.classList.add("held");
  }
  function release() {
    for (const n of held.keys()) note(n, 0);
    clearTimers();
  }
  function finish() {
    clearInterval(draftTimer);
    release();
    if (!recording) return;
    api.stop();
    recording = false;
    if (take.parts[1].length) {
      take.bars = Math.max(
        take.parts[0].length ? take.bars : 1,
        Math.ceil(
          Math.max(...take.parts[1].map((x) => x.t + x.d)) / take.meter,
        ),
      );
      take.performance = true;
      add(take.name, null);
      api.take(take);
    }
  }
  function field(name, value) {
    if (name === "size") {
      size = value + 3;
      inversion = 0;
    }
    if (name === "inv") inversion = value;
    if (name === "scale") scale = value;
    if (name === "skill") {
      clearTimers();
      skill = value;
      generate();
    }
    api.render();
  }
  function connect() {
    return connectMidi((n, velocity, timestamp, channel) => {
      if (api.routeMidi(n, velocity, timestamp, channel)) return;
      if (!velocity || document.querySelector(".labkeys")) note(n, velocity);
    }, (disconnected) => {
      if (disconnected) device = "Retry MIDI";
      api.midiChanged(disconnected);
      if (document.querySelector(".labkeys")) api.render();
    });
  }
  async function run(action, i) {
    if (action === "key") {
      key = i % 12;
      minor = i >= 12;
      degree = inversion = 0;
      scale = +minor;
      mode = "lab";
      api.view("train");
    }
    if (action === "degree") {
      degree = i;
      preview(tones(selected()), 1);
    }
    if (action === "hear") preview(tones(selected()), 1);
    if (action === "insert") return api.insert(selected(), key, minor);
    if (action === "down" || action === "up")
      octave = Math.max(1, Math.min(7, octave + (action === "up" ? 1 : -1)));
    if (action === "midi") {
      try {
        await connect();
      } catch (e) {
        device = "Retry MIDI";
        feedback = e.message;
      }
    }
    if (action === "record" || action === "backing") {
      if (recording) finish();
      else {
        release();
        api.stop();
        clock = null;
        recording = true;
        const song = api.song();
        take = api.blank("Take " + new Date().toLocaleString());
        Object.assign(take, { bpm: song.bpm, meter: song.meter, key, minor });
        if (action === "backing") {
          Object.assign(take, {
            key: song.key,
            minor: song.minor,
            style: song.style,
            bars: song.bars,
            glide: song.glide,
            swing: song.swing,
            sub: song.sub,
          });
          take.parts = structuredClone(song.parts);
          take.parts[1] = [];
          clock = api.backing(take);
        }
      }
    }
    if (action === "lab" || action === "drill") {
      clearTimers();
      mode = action;
      if (action === "drill") generate();
    }
    if (["weak", "skill", "next"].includes(action)) {
      clearTimers();
      if (action !== "next") skill = action === "weak" ? weakest() : i;
      mode = "drill";
      generate();
      api.view("train");
    }
    if (action === "answer") return answer(i);
    if (action === "replay") return listen();
    if (action === "learned") {
      const song = api.songs()[i];
      song.learned = !song.learned;
      api.save(song);
    }
    if (action === "task") {
      lesson = { i, start: Date.now() };
      sessionStorage.setItem("activeLesson", JSON.stringify(lesson));
      if (i === 4) api.view("study");
      else {
        mode = i === 2 || i === 3 ? "drill" : "lab";
        if (mode === "drill") {
          skill = i === 2 ? 0 : 5;
          generate();
        }
        api.view("train");
      }
    }
    if (action === "finish" && lesson) {
      add(plan[lesson.i], null, {
        task: lesson.i,
        seconds: Math.floor((Date.now() - lesson.start) / 1000),
      });
      lesson = null;
      sessionStorage.removeItem("activeLesson");
    }
    api.render();
  }
  function timer() {
    const el = document.querySelector("#timer");
    if (el)
      el.textContent = lesson
        ? plan[lesson.i] +
          " · " +
          Math.floor((Date.now() - lesson.start) / 1000) +
          " seconds"
        : "Choose an exercise to start.";
  }
  lesson = JSON.parse(sessionStorage.getItem("activeLesson") || "null");
  setInterval(timer, 1000);
  return {
    connect,
    html,
    field,
    run,
    note,
    release,
    finish,
    lesson: () => lesson,
    recording: () => recording,
  };
}
