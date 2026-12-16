import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  preview: { host: "127.0.0.1", port: 4188, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.audioTime = 0;
    const Audio = window.AudioContext;
    window.AudioContext = class extends Audio {
      get currentTime() { return window.audioTime; }
    };
    window.keyboard = { name: "Test keyboard", type: "input", state: "connected" };
    window.midi = { inputs: new Map([[1, window.keyboard]]) };
    navigator.requestMIDIAccess = async () => window.midi;
  });

  await page.goto("http://127.0.0.1:4188");
  const action = (id) => page.locator(`[data-act="${id}"]`).first();
  const attempt = page.locator(".guided-action");
  const status = page.locator(".guided-status");
  const dialog = page.locator("dialog");
  const attemptStart = 0.045 + 3 * 60 / 108;
  async function strike(ms, pitch, deliveryDelay = 0) {
    await page.evaluate(({ time, pitch, deliveryDelay }) => {
      window.audioTime = time;
      window.keyboard.onmidimessage({
        data: [144, pitch, 90], timeStamp: performance.now() - deliveryDelay,
      });
      window.keyboard.onmidimessage({ data: [128, pitch, 0] });
    }, { time: attemptStart + (ms + deliveryDelay) / 1000, pitch, deliveryDelay });
  }
  async function openGuided() {
    await action("practice").click();
    await action("guided").click();
  }

  await action("bounds").click();
  await page.locator("#to").fill("1");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await openGuided();
  assert.match(await dialog.innerText(), /Bar 1 · 108 BPM/);
  assert.match(await dialog.innerText(), /Project backing/);
  await attempt.click();
  await page.getByRole("button", { name: "Start attempt" }).waitFor();
  await attempt.click();
  assert.equal(await status.innerText(), "Count in · 3");
  await strike(-200, 72);
  await strike(0, 72);
  await strike(250, 60);
  await strike(3 * 60 / 108 * 500 - 100, 74, 80);
  await page.evaluate((end) => {
    window.audioTime = end;
  }, attemptStart + 3 * 60 / 108 + 0.2);
  await page.getByRole("button", { name: "Retry", exact: true }).waitFor();
  const rows = await dialog.locator("tbody tr").evaluateAll((elements) =>
    elements.map((row) => Array.from(row.cells, (cell) => cell.textContent.trim())),
  );
  assert.deepEqual(rows.filter((_, index) => index !== 2), [
    ["Bar 1 · Beat 1", "C5", "On time", "0 ms"],
    ["Bar 1 · Beat 1.45", "C4", "Extra", "—"],
    ["Bar 1 · Beat 3", "E5", "Missed", "—"],
  ]);
  assert.deepEqual(rows[2].slice(0, 3), ["Bar 1 · Beat 2.5", "D5", "Early"]);
  assert.match(rows[2][3], /^-(?:99|100|101) ms$/);

  await attempt.click();
  assert.match(await dialog.innerText(), /Bar 1 · 108 BPM/);
  assert.equal(await dialog.locator("tbody tr").count(), 0);
  await page.evaluate(() => {
    window.keyboard.state = "disconnected";
    window.midi.onstatechange({ port: window.keyboard });
  });
  assert.match(await status.innerText(), /Keyboard disconnected/);
  await page.getByRole("button", { name: "Connect MIDI" }).waitFor();
  await page.evaluate(() => {
    window.keyboard.state = "connected";
    window.midi.onstatechange({ port: window.keyboard });
  });
  await page.getByRole("button", { name: "Retry", exact: true }).waitFor();
  await attempt.click();
  await page.evaluate(() => window.dispatchEvent(new Event("cadencepause")));
  assert.match(await status.innerText(), /Attempt stopped/);
  assert.equal(await dialog.locator("tbody tr").count(), 0);
  await dialog.getByRole("button", { name: "Close" }).click();
  await action("mute:0").click();
  await openGuided();
  assert.match(await dialog.innerText(), /Click only/);
  await page.keyboard.press("Escape");
  await page.locator("dialog:not([open])").waitFor({ state: "attached" });
  await action("library").click();
  await dialog.getByRole("button", { name: "New project" }).click();
  await action("study").click();
  await openGuided();
  assert.match(await status.innerText(), /No melody notes start here/);
  assert.equal(await attempt.isVisible(), false);
  assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  await server.httpServer.close();
}
