export const names = "C C# D Eb E F F# G Ab A Bb B".split(" ");
export const types = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  aug: [0, 4, 8],
  m7b5: [0, 3, 6, 10],
  dim7: [0, 3, 6, 9],
  6: [0, 4, 7, 9],
  9: [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  "m7♭9": [0, 3, 7, 10, 13],
  "ø♭9": [0, 3, 6, 10, 13],
};
export const pc = (n) => ((n % 12) + 12) % 12;
export const label = (n) => names[pc(n)] + (Math.floor(n / 12) - 1);
export const title = (c) =>
  names[pc(c.n)] + c.q + (c.i ? "/" + names[pc(tones(c)[0])] : "");
export function tones(c) {
  const a = types[c.q].map((x) => c.n + x);
  const bass = a[c.i ?? 0];
  for (let j = 0; j < c.i; j++) while (a[j] < bass) a[j] += 12;
  return a.sort((a, b) => a - b);
}
export const tracks = ["Chords", "Melody", "Drums", "Bass"];
export const kit = [
  "Kick",
  "Snare",
  "Clap",
  "Closed hat",
  "Open hat",
  "Percussion",
];
export function blank(name = "Untitled") {
  return {
    name,
    bpm: 96,
    key: 0,
    minor: false,
    meter: 4,
    bars: 4,
    parts: [[], [], [], []],
    mix: tracks.map(() => ({ level: 70 })),
    style: 0,
    swing: 0,
    goals: {},
    versions: [],
  };
}
// Adaptations of Greensleeves (traditional, 19th century carol setting)
// and New Britain (Southern Harmony, 1835). Durations in quarter beats.
export function library(id) {
  const green = id === 0,
    jazz = id === 2;
  const p = blank(
    ["Greensleeves", "Amazing Grace", "New Britain · Syncopation"][id],
  );
  Object.assign(p, {
    meter: 3,
    bars: 16,
    bpm: green ? 108 : 84,
    key: green ? 9 : 7,
    minor: green,
    style: jazz ? 2 : 1,
    credit: green
      ? "Traditional · What Child Is This? (1871)"
      : "New Britain · Southern Harmony (1835)",
  });
  let line = green
    ? "72:1.5 74:.5 76 77:1.5 76:.5 74 71:1.5 67:.5 69 71:1.5 72:.5 71 69:1.5 68:.5 69 71:1.5 68:.5 64 69:2.5 68:.5 69:3 79:2 79 77:1.5 76:.5 74 71:1.5 67:.5 69 71:1.5 72:.5 71 69:1.5 68:.5 69 71:1.5 68:.5 64 69:2.5 68:.5 69:3"
    : "67:2 71:.5 67:.5 71:2 69 67:2 64 62:2 62 67:2 71:.5 67:.5 71:2 69 74:3 74:2 71 74:2 71:.5 67:.5 71:2 69 67:2 64 62:2 62 67:2 71:.5 67:.5 71:2 69 67:3 67:3";
  let t = 0;
  for (let token of line.split(" ")) {
    let [n, d = 1] = token.split(":").map(Number);
    p.parts[1].push({ n, t, d });
    t += d;
  }
  const chords = green
    ? "Am F G G Am E7 Am Am C F G G Am E7 Am Am"
    : jazz
      ? "Gmaj7 G7 Cmaj7 Gmaj7 Gmaj7 Em7 Am7 D7 Gmaj7 G7 Cmaj7 Gmaj7 Em7 D7 Gmaj7 Gmaj7"
      : "G G7 C G G Em D D7 G G7 C G G D7 G G";
  p.parts[0] = chords.split(" ").map((x, k) => ({
    t: k * 3,
    d: 3,
    n: 48 + names.indexOf(x[0]),
    q: x.slice(1),
    i: 0,
  }));
  return p;
}
export function theory(c, n, prev, key, minor, next) {
  if (!c) return "Select a chord or add harmony to explore this passage.";
  const a = tones(c).map(pc),
    r = pc(c.n - key);
  let degree = [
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
  ][r];
  if (types[c.q][1] === 3) degree = degree.toLowerCase();
  let role =
    r === 0
      ? "tonic, the point of rest"
      : r === 7
        ? "dominant, creating a pull toward home"
        : r === 5 || r === 2
          ? "often prepares the dominant"
          : r === (minor ? 3 : 9)
            ? "shares notes with the tonic"
            : "adds contrast to the tonic";
  let text =
    degree +
    " in " +
    names[key] +
    (minor ? " minor" : " major") +
    " · " +
    role +
    ". " +
    [
      "Root position",
      "First inversion",
      "Second inversion",
      "Third inversion",
      "Fourth inversion",
    ][c.i] +
    ". ";
  if (prev) {
    const common = tones(prev)
      .map(pc)
      .filter((x) => a.includes(x))
      .map((x) => names[x]);
    text += common.length
      ? "Keep " +
        common.join(" and ") +
        " steady from " +
        title(prev) +
        " to connect the chords. "
      : "Move each voice to the nearest available chord tone from " +
        title(prev) +
        ". ";
  }
  if (n) {
    let pos = a.indexOf(pc(n.n));
    text +=
      label(n.n) +
      (pos < 0
        ? " adds tension outside the chord. " +
          (next && Math.abs(next.n - n.n) <= 2 && a.includes(pc(next.n))
            ? "It resolves by step to " + label(next.n) + "."
            : "")
        : " reinforces the chord as its " +
          ({
            0: "root",
            3: "minor third",
            4: "major third",
            7: "fifth",
            10: "minor seventh",
            11: "major seventh",
          }[pc(n.n - c.n)] || "color tone") +
          ".");
  }
  return text;
}
