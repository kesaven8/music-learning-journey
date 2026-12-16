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
            { name: "connectMidi", rtype: "promise" },
          ],
        },
      ],
      nativeCallback(plugin, method, options, callback) {
        window[options.eventName] = callback;
        return "id";
      },
      nativePromise: async (name, method, options) => {
        if (method === "openVideo") window.opened = options.id;
        if (method === "connectMidi") return { name: "USB piano" };
        if (method === "playback") window.nativePlayback = options.active;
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
  await page.getByRole("button", { name: "Library", exact: true }).click();
  await page.locator('[data-act="open:0"]').click();
  await page.locator("[data-act=practice]").click();
  await page.locator("[data-act=guided]").click();
  const attempt = page.locator(".guided-action");
  await attempt.click();
  await page.getByRole("button", { name: "Start attempt" }).waitFor();
  await attempt.click();
  await page.waitForFunction(() => window.nativePlayback === true);
  await page.evaluate(() => {
    window.midi({ status: 144, n: 72, v: 90 });
    window.midi({ removed: true });
  });
  await page.getByRole("button", { name: "Connect MIDI" }).waitFor();
  await page.waitForFunction(() => window.nativePlayback === false);
  assert.match(await page.locator(".guided-status").innerText(), /Keyboard disconnected/);
  assert.equal(await page.locator(".guided-report tr").count(), 0);
  console.log("Simulated Android sharing, intents and guided MIDI disconnect passed");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.httpServer.close();
}
