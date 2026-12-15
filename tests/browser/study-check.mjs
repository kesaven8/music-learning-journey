import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { videoId } from "../../src/theory/song-study.js";
const id = "abc123456_-";
for (const url of [
  "https://youtu.be/",
  "Shared https://www.youtube.com/watch?v=",
  "youtube.com/shorts/",
  "https://m.youtube.com/watch?v=",
])
  assert.equal(
    videoId(url + id + "&list=z".replace("&", url.includes("?") ? "&" : "?")),
    id,
  );
for (const url of [
  "https://youtube.com.fake/watch?v=" + id,
  "https://youtu.be/x",
  "https://evil.net/shorts/" + id,
])
  assert.equal(videoId(url), null);
const server = await preview({
  preview: { host: "127.0.0.1", port: 4181, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 768 },
    hasTouch: true,
  });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  const tap = (a) =>
    page
      .locator('[data-act="' + a + '"]')
      .last()
      .tap();
  await page.goto("http://127.0.0.1:4181");
  await page.waitForSelector(".song");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.context().setOffline(true);
  for (const [i, name] of ["test.mp3", "check.wav", "check.mp4"].entries()) {
    await tap("import");
    await tap("youtube");
    await page.fill("#link", "https://youtu.be/abc123456_" + i);
    await page.fill("#songTitle", name);
    await page.locator("form .on").click();
    await page.locator("#attachment").setInputFiles("tests/fixtures/" + name);
    await page.waitForSelector(".wave canvas", { timeout: 20000 });
    console.log(name, await page.locator(".event").count());
    await tap("source");
    await tap("play");
    await page.waitForTimeout(550);
    await tap("play");
    await tap("source");
    await tap("section");
    await page.selectOption("[data-change=sectionName]", "2");
    await page.locator("form .on").click();
    await page.locator(".event:not(.mini)").first().click();
    await page.fill("#pitch", "48");
    await page.selectOption("[data-change=quality]", "0");
    await page.locator("form .on").click();
    assert.match(await page.locator(".insight").innerText(), /C6/);
    await page.reload();
    await page.waitForSelector('[data-act="jump:0"]');
    await page.waitForSelector(".wave canvas");
  }
  await tap("library");
  const d = page.waitForEvent("download");
  await tap("export");
  const file = await d;
  await tap("library");
  await page.locator("#archive").setInputFiles(await file.path());
  await tap("merge");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.waitForSelector(".wave canvas");
  await page.waitForSelector("[data-act=video]");
  console.log("restored", await page.locator(".song").innerText());
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.httpServer.close();
}
