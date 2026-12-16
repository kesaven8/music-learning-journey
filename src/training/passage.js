export const matchWindow = 180;
const onTimeWindow = 60;

export function passageTargets(notes, start, end, bpm) {
  return notes
    .filter(({ t }) => t >= start && t < end)
    .map(({ n, t, uncertain }) => ({
      n,
      ms: ((t - start) * 60000) / bpm,
      uncertain,
    }))
    .sort((a, b) => a.ms - b.ms);
}

export function gradePassage(targets, played, duration) {
  const inputs = played.slice().sort((a, b) => a.ms - b.ms);
  const candidates = [];
  let first = 0;
  for (const target of targets) {
    while (inputs[first]?.ms < target.ms - matchWindow) first++;
    for (let i = first; i < inputs.length; i++) {
      const input = inputs[i];
      const delta = input.ms - target.ms;
      if (delta > matchWindow) break;
      if (input.n === target.n) candidates.push({ target, input, delta });
    }
  }
  // Stable sorting keeps chronological priority for equally close strikes.
  candidates.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
  const matches = new Map();
  const used = new Set();
  for (const { target, input, delta } of candidates) {
    if (matches.has(target) || used.has(input)) continue;
    matches.set(target, delta);
    used.add(input);
  }
  const results = targets.map((target) => {
    const delta = matches.get(target);
    let status = "Missed";
    if (delta !== undefined) {
      if (Math.abs(delta) <= onTimeWindow) status = "On time";
      else status = delta < 0 ? "Early" : "Late";
    }
    return { ...target, status, delta };
  });
  for (const input of inputs) {
    if (!used.has(input) && input.ms >= 0 && input.ms < duration)
      results.push({ ...input, status: "Extra" });
  }
  return results.sort((a, b) => a.ms - b.ms);
}
