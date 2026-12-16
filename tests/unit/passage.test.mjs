import assert from "node:assert/strict";
import { test } from "node:test";
import { gradePassage, passageTargets } from "../../src/training/passage.js";

test("passage targets use note onsets, exclude the end and retain estimated pitches", () => {
  const notes = [
    { n: 65, t: 2, uncertain: true },
    { n: 66, t: 1.5, d: 2 },
    { n: 67, t: 1.75 },
    { n: 69, t: 2.25 },
  ];
  assert.deepEqual(passageTargets(notes, 1.75, 2.25, 120), [
    { n: 67, ms: 0, uncertain: undefined },
    { n: 65, ms: 125, uncertain: true },
  ]);
});

test("scoring uses exact pitch and inclusive timing windows", () => {
  const targets = [60, 61, 62, 63, 64, 65].map((n, i) => ({ n, ms: i * 400 }));
  const played = [
    { n: 60, ms: -180 }, { n: 61, ms: 340 }, { n: 62, ms: 860 },
    { n: 63, ms: 1380 }, { n: 64, ms: 1781 }, { n: 77, ms: 2000 },
    { n: 71, ms: -1 }, { n: 72, ms: 2050 },
  ];
  assert.deepEqual(gradePassage(targets, played, 2050).map(
    ({ n, status, delta }) => [n, status, delta],
  ), [
    [60, "Early", -180], [61, "On time", -60], [62, "On time", 60],
    [63, "Late", 180], [64, "Missed", undefined], [64, "Extra", undefined],
    [65, "Missed", undefined], [77, "Extra", undefined],
  ]);
});

test("simultaneous and repeated notes receive separate matches including a late strike after the end", () => {
  const targets = [{ n: 60, ms: 0 }, { n: 64, ms: 0 }, { n: 60, ms: 200 }];
  const played = [{ n: 60, ms: 290 }, { n: 64, ms: 0 }, { n: 60, ms: 80 }];
  assert.deepEqual(gradePassage(targets, played, 250).map(({ delta }) => delta), [80, 0, 90]);
  assert.deepEqual(gradePassage(targets, [{ n: 60, ms: 100 }], 250).map(
    ({ status }) => status,
  ), ["Late", "Missed", "Missed"]);
});
