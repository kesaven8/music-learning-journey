import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4187, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 1200, height: 870 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    if (!errors.length) console.log(e.stack);
    errors.push(e.message);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 250));
  });
  await page.addInitScript(() => {
    window.port = { name: "Test device" };
    navigator.requestMIDIAccess = async () => ({
      inputs: new Map([[1, window.port]]),
    });
  });
  page.setDefaultTimeout(15000);
  page.on("requestfailed", (r) => console.log(r.url(), r.failure()));
  await page.goto("http://127.0.0.1:4187");
  const tap = async (a) =>
    page
      .locator('[data-act="' + a + '"]')
      .first()
      .tap();
  const tr = async (a) =>
    page
      .locator('[data-tr="' + a + '"]')
      .first()
      .tap();
  await tap("train");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  await page.reload();
  await tap("train");
  await page.locator('[data-tr=key][data-i="0"]').tap();
  await page.selectOption("[data-field=size]", "2");
  await tr("degree");
  await tr("insert");
  await tap("newHarmony");
  await tr("drill");
  await tr("answer");
  for (let i = 0; i < 16; i++) {
    await page.selectOption("[data-field=skill]", String(i));
    assert.ok(await page.locator(".quiz h2").innerText());
  }
  await tap("progress");
  await tr("task");
  await tr("finish");
  await tap("progress");
  const accuracy = await page.locator(".metrics button").first().innerText();
  assert.match(accuracy, /\(1\)/);
  await tap("library");
  await tap("open:0");
  await tap("score");
  console.log("score opened", await page.locator("#pages").count());
  await page.waitForSelector("#pages canvas");
  await page.waitForTimeout(300);
  await tap("play");
  await page.waitForTimeout(1400);
  await tap("play");
  assert.notEqual(await page.locator("#pos").innerText(), "1.1");
  await page.selectOption("[data-change=editScore]", "1-0");
  await page.fill("#pitch", "71");
  await page.locator("form .on").click();
  await page.waitForSelector("#pages canvas");
  for (const fmt of ["MusicXML", "PDF", "PNG", "MIDI", "WAV", "Cadence"]) {
    const d = page.waitForEvent("download");
    await tap("output:" + fmt);
    const file = await d;
    const bytes = fs.readFileSync(await file.path());
    console.log(fmt, bytes.length, bytes.subarray(0, 6).toString("hex"));
    assert.ok(bytes.length > 40);
    assert.ok(
      bytes.subarray(0, 6).toString("hex").startsWith(
        {
          PDF: "25504446",
          PNG: "89504e47",
          MusicXML: "3c3f786d",
          MIDI: "4d546864",
          WAV: "52494646",
          Cadence: "504b0304",
        }[fmt],
      ),
    );
  }
  await tap("train");
  await tr("lab");
  await tr("midi");
  await tr("record");
  await page.evaluate(() => window.port.onmidimessage({ data: [144, 60, 92] }));
  await page.waitForTimeout(280);
  await page.evaluate(() => window.port.onmidimessage({ data: [128, 60, 0] }));
  await tr("record");
  await page.waitForSelector("#pages canvas");
  console.log("take", await page.locator(".song").innerText());
  await tap("play");
  await page.waitForTimeout(600);
  await tap("play");
  await tap("library");
  await tap("open:0");
  await tap("train");
  await tr("backing");
  await page.locator('[data-play="60"]').tap();
  await tr("record");
  await page.waitForSelector("#pages canvas");
  await page.reload();
  await tap("progress");
  assert.equal(
    await page.locator(".metrics button").first().innerText(),
    accuracy,
  );

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.httpServer.close();
}
