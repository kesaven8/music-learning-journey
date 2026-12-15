import type { Project } from "../storage/database.ts";
export function transpose(song: Pick<Project, "key" | "parts">, shift: number) {
  const pitched = [...song.parts[0], ...song.parts[1], ...song.parts[3]];
  if (
    !Number.isInteger(shift) ||
    pitched.some(({ n }) => n + shift < 0 || n + shift > 127)
  )
    return false;
  for (const item of pitched) item.n += shift;
  song.key = (((song.key + shift) % 12) + 12) % 12;
  return true;
}
export function duplicateSection(song: Project, from: number, to: number) {
  const offset = song.bars * song.meter;
  if (
    !Number.isFinite(from) ||
    !Number.isFinite(to) ||
    from < 0 ||
    to <= from ||
    to > offset
  )
    throw RangeError("Invalid loop boundaries");
  for (const part of song.parts) {
    const copy = part
      .filter((x) => x.t < to && x.t + x.d > from)
      .map((x) => {
        const start = Math.max(from, x.t);
        return {
          ...x,
          t: offset + start - from,
          d: Math.min(to, x.t + x.d) - start,
        };
      });
    part.push(...copy);
  }
  song.bars += Math.ceil((to - from) / song.meter);
  return offset;
}
