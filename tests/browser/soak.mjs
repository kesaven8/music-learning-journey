import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4193, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cdp = await page.context().newCDPSession(page);
  await page.goto("http://127.0.0.1:4193");
  await page.locator("[data-act=loop]").click();
  await page.locator("[data-act=play]").click();
  const samples = [];
  const start = Date.now();
  for (let i = 0; i <= 60; i++) {
    await page.waitForTimeout(Math.max(0, start + i * 60000 - Date.now()));
    const position = () => page.locator("#pos").innerText();
    const before = await position();
    assert.deepEqual(errors, []);
    await page.waitForFunction(
      (value) => document.querySelector("#pos").textContent !== value,
      before,
      { timeout: 10000 },
    );
    assert.equal(await page.locator(".boundary").count(), 2);
    await cdp.send("HeapProfiler.collectGarbage");
    const { usedSize } = await cdp.send("Runtime.getHeapUsage");
    samples.push(usedSize);
    if (i % 5 === 0)
      console.log("Minute", i, "heap MiB", (usedSize / 1048576).toFixed(2));
  }
  assert.ok(
    samples.at(-1) < samples[5] + 10 * 1024 * 1024,
    "Retained JS heap grew by 10 MiB",
  );
} finally {
  await browser?.close();
  await server.httpServer.close();
}
