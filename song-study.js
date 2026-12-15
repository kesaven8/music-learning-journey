import { pc, tones, names, label, title, types } from "./music.js";

export function videoId(text) {
  for (const token of text.trim().split(/\s+/)) {
    try {
      const url = new URL(/^https?:/i.test(token) ? token : "https://" + token);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password
      )
        continue;
      const host = url.hostname.replace(/^www\./, "");
      const path = url.pathname.replace(/\/$/, "");
      let id;
      if (host === "youtu.be") id = path.slice(1);
      if (["youtube.com", "m.youtube.com", "music.youtube.com"].includes(host))
        id =
          path === "/watch"
            ? url.searchParams.get("v")
            : path.match(/^\/shorts\/([^/]+)$/)?.[1];
      if (id && /^[\w-]{11}$/.test(id)) return id;
    } catch {
      continue;
    }
  }
  return null;
}
export const sections = ["Intro", "Verse", "Chorus", "Bridge", "Outro"];
const degrees = [
  "1",
  "♭2",
  "2",
  "♭3",
  "3",
  "4",
  "♯4",
  "5",
  "♭6",
  "6",
  "♭7",
  "7",
];
export function roman(c, key) {
  let numeral = [
    "I",
    "♭II",
    "II",
    "♭III",
    "III",
    "IV",
    "♯IV",
    "V",
    "♭VI",
    "VI",
    "♭VII",
    "VII",
  ][pc(c.n - key)];
  if (types[c.q][1] === 3) numeral = numeral.toLowerCase();
  return (
    numeral +
    ({ m: "", m7: "7", dim: "°", dim7: "°7", m7b5: "ø7", aug: "+" }[c.q] ?? c.q)
  );
}
export function explain(song, c, n) {
  const { key, minor, parts } = song;
  const scale = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const index = parts[0].indexOf(c),
    nextChord = parts[0][index + 1],
    previous = parts[0][index - 1];
  const lines = [];
  if (c) {
    const degree = pc(c.n - key),
      notes = tones(c).map(pc);
    const outside = notes.filter((x) => !scale.includes(pc(x - key)));
    if (!outside.length)
      lines.push(
        "All chord tones belong to " +
          names[key] +
          (minor ? " natural minor." : " major."),
      );
    else if (
      nextChord &&
      pc(c.n - nextChord.n) === 7 &&
      pc(nextChord.n - key) !== 0 &&
      scale.includes(pc(nextChord.n - key)) &&
      ["", "7", "9"].includes(c.q)
    ) {
      lines.push(
        "A possible secondary dominant. Its major third, " +
          names[pc(c.n + 4)] +
          ", leads up a semitone to the root of " +
          title(nextChord) +
          ".",
      );
    } else if (
      !minor &&
      [
        [5, "m"],
        [8, ""],
        [10, ""],
        [3, ""],
      ].some(([r, q]) => degree === r && c.q === q)
    ) {
      lines.push(
        "This chord may be borrowed from the parallel minor. Listen for " +
          outside.map((x) => names[x]).join(" and ") +
          ".",
      );
    } else if (minor && degree === 7 && ["", "7"].includes(c.q)) {
      lines.push("The raised seventh of the minor key pulls toward the tonic.");
    } else
      lines.push(
        outside.map((x) => names[x]).join(" and ") +
          " adds color outside the scale.",
      );
    if (c.q === "9")
      lines.push(
        "The ninth extends the dominant seventh with " +
          names[pc(c.n + 14)] +
          ".",
      );
    if (types[c.q].includes(10) && nextChord && pc(c.n - nextChord.n) === 7)
      lines.push(
        "The chord’s seventh can resolve downward as the harmony changes.",
      );
    if (n && !notes.includes(pc(n.n))) {
      const i = parts[1].indexOf(n),
        before = parts[1][i - 1],
        after = parts[1][i + 1];
      if (
        after &&
        after.t < c.t + c.d &&
        notes.includes(pc(after.n)) &&
        Math.abs(n.n - after.n) <= 2
      ) {
        if (
          previous &&
          n.t < c.t &&
          tones(previous).map(pc).includes(pc(n.n)) &&
          after.n < n.n
        )
          lines.push(
            "A possible suspension. The held note becomes tense over the new chord and steps down to " +
              label(after.n) +
              ".",
          );
        else if (
          before &&
          before.t >= c.t &&
          notes.includes(pc(before.n)) &&
          Math.abs(n.n - before.n) <= 2 &&
          (n.n - before.n) * (after.n - n.n) > 0
        )
          lines.push(
            "A passing tone connects " +
              label(before.n) +
              " and " +
              label(after.n) +
              " by step.",
          );
      }
    }
  }
  if (n)
    lines.push(
      label(n.n) +
        " · scale degree " +
        degrees[pc(n.n - key)] +
        " · " +
        Number(n.d.toFixed(2)) +
        " beats" +
        (n.uncertain ? " · Check this note by ear." : "."),
    );
  return lines.join(" ");
}
export function plot(canvas, song, start, width) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d"),
    w = canvas.width,
    h = canvas.height;
  const samples = 6000 / song.original;
  ctx.fillStyle = "#6ed8ca";
  for (let x = 0; x < w; x++) {
    const from = Math.floor((start + (x * width) / w) * samples);
    const to = Math.ceil((start + ((x + 1) * width) / w) * samples);
    let peak = 0;
    for (let i = from; i < to; i++) peak = Math.max(peak, song.peaks[i] || 0);
    const height = (peak / 255) * (h - 6);
    ctx.fillRect(x, (h - height) / 2, 1, height);
  }
  ctx.fillStyle = "#ffb563";
  for (const b of song.beats || [])
    if (b >= start && b < start + width)
      ctx.fillRect(((b - start) * w) / width, 0, 2, 10);
}
