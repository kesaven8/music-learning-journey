import test from "node:test";
import assert from "node:assert/strict";
import { pc, types, tones, blank } from "../../src/theory/music.js";
import { palette, fifths } from "../../src/training/practice.js";
import { videoId } from "../../src/theory/song-study.js";
import { performanceEvents } from "../../src/audio/audio.js";
import { verifiedResult } from "../../src/analysis/results.ts";
import { transpose } from "../../src/arrangement/sections.ts";
test("transposition preserves rhythm, drums and the entire project on failure", () => {
  const p = blank();
  p.parts = [
    [{ t: 0, d: 1, n: 48, q: "m", i: 1 }],
    [{ t: 0, d: 1, n: 60 }],
    [{ t: 0.5, d: 0.25, n: 2 }],
    [{ t: 0, d: 1, n: 24 }],
  ];
  const before = structuredClone(p);
  assert.equal(transpose(p, -25), false);
  assert.deepEqual(p, before);
  assert.equal(transpose(p, -1), true);
  assert.equal(p.key, 11);
  assert.deepEqual(
    p.parts.map((x) => x[0].n),
    [47, 59, 2, 23],
  );
  transpose(p, 1);
  assert.deepEqual(p, before);
});
test("fifths cover each pitch class once", () => {
  assert.equal(new Set(fifths).size, 12);
  fifths.forEach((x, i) => assert.equal(pc(fifths[(i + 1) % 12] - x), 7));
});
for (const minor of [false, true])
  for (let root = 0; root < 12; root++)
    test("diatonic harmony in " + root + (minor ? " minor" : " major"), () => {
      const scale = (
        minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11]
      ).map((x) => pc(x + root));
      for (const size of [3, 4, 5]) {
        const chords = palette(root, minor, size);
        assert.deepEqual(
          chords.map((c) => pc(c.n)),
          scale,
        );
        chords.forEach((c, i) => {
          assert.equal(types[c.q].length, size);
          for (let inv = 0; inv < size; inv++) {
            const notes = tones({ ...c, i: inv });
            assert.deepEqual(
              new Set(notes.map(pc)),
              new Set(
                Array.from({ length: size }, (_, j) => scale[(i + 2 * j) % 7]),
              ),
            );
            assert.equal(pc(notes[0]), scale[(i + 2 * inv) % 7]);
          }
        });
      }
    });
test("YouTube share links and spoofed hosts", () => {
  const id = "abc123456_-";
  for (const url of [
    "https://youtu.be/",
    "Shared https://www.youtube.com/watch?v=",
    "youtube.com/shorts/",
    "https://m.youtube.com/watch?v=",
  ])
    assert.equal(videoId(url + id), id);
  for (const url of [
    "https://youtube.com.fake/watch?v=" + id,
    "https://youtu.be/x",
    "https://evil.net/shorts/" + id,
  ])
    assert.equal(videoId(url), null);
});
test("glide, swing, boundaries, levels and solo", () => {
  const p = blank();
  p.glide = true;
  p.swing = 20;
  p.parts[2] = [
    { n: 0, t: 0.25, d: 0.25, accent: true },
    { n: 2, t: 1, d: 0.25 },
  ];
  p.parts[3] = [
    { n: 40, t: 0, d: 1 },
    { n: 42, t: 0.5, d: 1 },
  ];
  const events = performanceEvents(p, 0, 1);
  assert.deepEqual(
    events.map((e) => e[0]),
    [0, 0.3, 0.5],
  );
  assert.equal(events[2][5], 40);
  assert.equal(events[2][2], 0.5);
  assert.ok(events[1][3] > events[0][3]);
  p.mix[3].solo = true;
  assert.deepEqual(
    performanceEvents(p).map((x) => x[4]),
    [3, 3],
  );
  p.mix[3].mute = true;
  assert.equal(performanceEvents(p).length, 0);
});
test("reject incomplete worker results", () =>
  assert.throws(() => verifiedResult({ bpm: 0 })));
