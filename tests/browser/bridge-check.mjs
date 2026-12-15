import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4184, strictPort: true },
});
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.androidBridge = {};
    window.Capacitor = {
      PluginHeaders: [
        {
          name: "Studio",
          methods: [
            { name: "addListener" },
            { name: "openVideo", rtype: "promise" },
            { name: "playback", rtype: "promise" },
          ],
        },
      ],
      nativeCallback(plugin, method, options, callback) {
        window[options.eventName] = callback;
        return "id";
      },
      nativePromise: async (name, method, options) => {
        if (method === "openVideo") window.opened = options.id;
      },
    };
  });
  await page.goto("http://127.0.0.1:4184");
  await page.waitForFunction(() => !!window.sharedText);
  await page.evaluate(() =>
    window.sharedText({
      text: "Video https://youtube.com/shorts/a1234567890?si=test",
    }),
  );
  await page.locator("form .on").click();
  await page.locator("[data-act=video]").click();
  await page.waitForFunction(() => !!window.opened);
  assert.equal(await page.evaluate(() => window.opened), "a1234567890");
  console.log("Simulated share and outbound Android intent payload passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.httpServer.close();
}
