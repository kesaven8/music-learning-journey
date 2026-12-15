import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { library } from "../../src/theory/music.js";
import { musicXML, midiFile } from "../../src/notation/score.js";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4194, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:4194");
  const act = async (name) =>
    page
      .locator('[data-act="' + name + '"]')
      .first()
      .click();
  const save = async () => page.locator("form .on").click();
  const file = page.locator("input[type=file]").first();
  const song = library(1);
  for (const [suffix, mimeType, data] of [
    ["mid", "audio/midi", midiFile(song)],
    ["musicxml", "application/xml", musicXML(song)],
  ]) {
    const name = "Roundtrip-" + suffix;
    await file.setInputFiles({
      name: name + "." + suffix,
      mimeType,
      buffer: Buffer.from(data),
    });
    await page.waitForFunction(
      (name) => document.querySelector(".song").textContent.trim() === name,
      name,
    );
    assert.ok(await page.locator('[data-lane="1"] .event').count());
    assert.ok(await page.locator('[data-lane="0"] .event').count());
  }
  await file.setInputFiles({
    name: "bad.xml",
    mimeType: "application/xml",
    buffer: Buffer.from("<score-partwise><beats>0</beats></score-partwise>"),
  });
  await page.getByText("Import failed").waitFor();
  await act("close");
  await act("practice");
  await page.fill("#note", "Repeat hands separately");
  await save();
  await act("ear");
  await act("hide:0");
  await page.getByText("Reveal answer").click();
  await act("arrange");
  await act("duplicate");
  await act("settings");
  await page.fill("#shift", "2");
  await save();
  await act("undo");
  await act("redo");
  await act("versions");
  await act("snapshot");
  await act("versions");
  await act("restore:0");
  await act("study");
  await act("practice");
  assert.equal(await page.inputValue("#note"), "Repeat hands separately");
  await act("close");
  await act("home");
  await act("play");
  await page.waitForFunction(
    () => document.getElementById("pos").textContent !== "1.1",
  );
  await act("play");
  assert.equal(await page.locator(".boundary").count(), 2);
  assert.deepEqual(errors, []);
  console.log(
    "MIDI, MusicXML, invalid score, exercise, arrangement versions and goals passed",
  );
} finally {
  await browser?.close();
  await server.httpServer.close();
}
