import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1", port: 4178 } });
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 1024, height: 768 },
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:4178");
  const tap = (a) =>
    page
      .locator('[data-act="' + a + '"]')
      .last()
      .tap();
  await tap("collapse");
  await tap("collapse");
  await tap("library");
  await tap("new");
  for (const i of [1, 2, 3, 0]) {
    await tap("track:" + i);
    await page
      .locator(".pitch")
      .nth(4)
      .tap({ position: { x: 10, y: 10 } });
    if (!i) await page.locator("form .on").click();
  }
  await tap("expand");
  await tap("zoomIn");
  await tap("expand");
  await tap("play");
  await page.waitForTimeout(400);
  await tap("play");
  await page.reload();
  await page.waitForSelector(".song");
  assert.equal(await page.locator(".event").count(), 4);
  for (const type of ["export", "backup"]) {
    await tap("library");
    const d = page.waitForEvent("download");
    await tap(type);
    const file = await d;
    await tap("library");
    await page.locator("#archive").setInputFiles(await file.path());
    await tap("merge");
    await page.waitForSelector("dialog", { state: "hidden" });
    console.log(
      file.suggestedFilename(),
      await page.locator(".song").innerText(),
    );
  }
  await tap("library");
  await tap("trash:0");
  await tap("recover:0");
  await page.setViewportSize({ width: 768, height: 1024 });
  console.log("width", await page.evaluate(() => document.body.scrollWidth));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.httpServer.close();
}
