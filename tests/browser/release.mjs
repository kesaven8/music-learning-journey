import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { performance } from "node:perf_hooks";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4191, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 966 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(15000);
  const tap = async (a) =>
    page
      .locator('[data-act="' + a + '"]')
      .first()
      .tap();
  const start = performance.now();
  await page.goto("http://127.0.0.1:4191");
  await page.waitForSelector(".song");
  const cold = performance.now() - start;
  console.log("Cold browser load", Math.round(cold), "ms");
  const capture = async (name) => {
    if (process.argv.includes("--screenshots"))
      await page.screenshot({ path: "docs/images/" + name + ".png" });
  };
  await capture("study");
  await tap("train");
  await capture("train");
  await tap("arrange");
  await tap("expand");
  await capture("arrange");
  await tap("expand");
  await tap("score");
  await page.waitForSelector("#pages canvas");
  await capture("score");
  await tap("progress");
  await capture("progress");
  for (const [width, height] of [
    [800, 1280],
    [1280, 800],
    [1600, 1000],
    [1366, 768],
    [1920, 1080],
    [768, 1024],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    for (const workspace of [
      "study",
      "train",
      "arrange",
      "score",
      "progress",
    ]) {
      await tap(workspace);
      if (workspace === "score") await page.waitForSelector("#pages canvas");
      const excess = await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      assert.ok(
        excess <= 1,
        workspace + " overflow at " + width + " by " + excess,
      );
      assert.ok(await page.locator('[data-act="play"]').isVisible());
    }
  }
  await tap("study");
  await tap("settings");
  await page.fill("#name", "Recovery test");
  await page.locator("form .on").click();
  await page.waitForFunction(
    () => document.getElementById("saveStatus").textContent === "Saved",
  );
  await tap("recovery");
  await tap("previewRestore:0");
  await tap("applyRestore");
  assert.match(await page.locator(".song").innerText(), /Recovered/);
  await tap("train");
  await page.locator('[data-tr="record"]').click();
  await page.locator('[data-play="60"]').tap();
  await page.waitForFunction(
    () => document.getElementById("saveStatus").textContent === "Saved",
  );
  await page.reload();
  await tap("draft");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.waitForFunction(
    () => document.querySelector("#saveStatus").textContent === "Saved",
  );
  await page.reload();
  await page.waitForSelector(".song");
  assert.match(await page.locator(".song").innerText(), /^Take /);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Layouts, saved edit and interrupted take passed");
} finally {
  await browser?.close();
  await server.httpServer.close();
}
