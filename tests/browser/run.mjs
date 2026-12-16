import { execFileSync } from "node:child_process";
for (const file of [
  "tablet",
  "train-check",
  "guided-check",
  "pads-check",
  "study-check",
  "roundtrip",
  "bridge-check",
  "release",
]) {
  console.log("Browser check", file);
  execFileSync(process.execPath, ["tests/browser/" + file + ".mjs"], {
    stdio: "inherit",
  });
}
