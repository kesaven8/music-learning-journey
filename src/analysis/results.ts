import type { MusicalEvent } from "../storage/database.ts";
export interface AnalysisResult {
  bpm: number;
  notes: MusicalEvent[];
  beats: number[];
  profiles: { t: number; a: number[] }[];
}
export function verifiedResult(result: AnalysisResult) {
  if (
    !Number.isFinite(result.bpm) ||
    result.bpm <= 0 ||
    !Array.isArray(result.profiles) ||
    !Array.isArray(result.notes) ||
    !Array.isArray(result.beats)
  )
    throw Error("Recording analysis returned incomplete timing information.");
  return result;
}
