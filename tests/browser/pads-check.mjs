import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({ preview: { host: "127.0.0.1", port: 4189, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => {
    window.voices = [];
    window.audioTime = 0;
    const param = () => ({
      setValueAtTime(value) { this.value = value; },
      setTargetAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {},
    });
    window.AudioContext = class {
      sampleRate = 44100;
      destination = {};
      get currentTime() { return window.audioTime; }
      resume() { return Promise.resolve(); }
      createBuffer() { return { getChannelData: () => new Float32Array(1) }; }
      createGain() { return { gain: param(), connect: node => node }; }
      createOscillator() {
        const voice = {
          frequency: param(), connect: node => node,
          start(at) { window.voices.push({ at, hz: this.frequency.value, stops: [] }); this.index = window.voices.length - 1; },
          stop(at) { window.voices[this.index].stops.push(at ?? window.audioTime); },
        };
        return voice;
      }
    };
    window.keyboard = { name: "Test controller", type: "input", state: "connected" };
    window.midiAccess = { inputs: new Map([[1, window.keyboard]]) };
    navigator.requestMIDIAccess = async () => window.midiAccess;
  });
  const action = id => page.locator(`[data-act="${id}"]`).first();
  const dialog = page.locator("dialog");
  const button = name => dialog.getByRole("button", { name, exact: true });
  const pad = index => page.locator(`[data-pad="${index}"]`);
  const pitch = n => 440 * 2 ** ((n - 69) / 12);
  const midi = (status, note, velocity = 100) =>
    page.evaluate(data => window.keyboard.onmidimessage({ data }), [status, note, velocity]);
  const voices = () => page.evaluate(() => window.voices);
  const clock = time => page.evaluate(value => { window.audioTime = value; }, time);
  async function selectBar(bar) {
    await action("bounds").click();
    await page.locator("#from").fill(String(bar));
    await page.locator("#to").fill(String(bar));
    await button("Save changes").click();
  }
  async function addCue(name) {
    await action("savePad").click();
    await dialog.getByLabel("Cue name").fill(name);
    await button("Save to pad").click();
  }
  async function learn(index) {
    await button(`Edit pad ${index}`).click();
    await button("MIDI Learn").click();
    await dialog.getByText("Hit a MIDI pad to assign it.", { exact: false }).waitFor();
  }

  await page.goto("http://127.0.0.1:4189");
  await selectBar(1);
  await addCue("Singer pickup");
  await learn(1);
  await midi(0x99, 36);
  await midi(0x89, 36, 0);
  assert.match(await pad(0).innerText(), /Ch 10/);
  await button("Close").click();
  await selectBar(2);
  await addCue("Second phrase");
  await learn(2);
  await midi(0x99, 36);
  assert.match(await dialog.locator(".pad-message").innerText(), /Already assigned/);
  await midi(0x99, 37);
  await midi(0x89, 37, 0);

  // A tempo typed immediately before a pointer press applies to that press.
  await dialog.getByLabel("Cue BPM").fill("120");
  await pad(0).tap();
  assert.equal((await voices())[0].hz, pitch(72));
  assert.equal((await voices())[0].at, 0);
  await clock(0.65);
  await page.waitForFunction(() => window.voices.length === 2);
  assert.equal((await voices())[1].at, 0.75);
  await button("Stop phrase").click();
  await midi(0x90, 36);
  assert.equal((await voices())[2].hz, pitch(36));
  assert.equal((await voices())[2].at, undefined);
  await midi(0x99, 36);
  await midi(0x89, 36, 0);
  assert.equal((await voices())[3].at, 0.65);
  assert.equal(await pad(0).evaluate(el => el.classList.contains("pad-playing")), true);
  if (process.argv.includes("--screenshots"))
    await dialog.screenshot({ path: "docs/images/melody-pads.png" });
  await midi(0x99, 36);
  assert.equal((await voices())[3].stops.length, 2);
  await midi(0x99, 37);
  const switched = await voices();
  assert.equal(switched[4].stops.length, 2);
  assert.equal(switched[5].hz, pitch(77));
  assert.equal(switched[2].stops.length, 0);

  await page.evaluate(() => window.dispatchEvent(new Event("cadencepause")));
  assert.equal((await voices())[2].stops.length, 1);
  assert.equal((await voices())[5].stops.length, 2);
  await pad(1).tap();
  assert.equal((await voices())[6].hz, pitch(77));
  await page.keyboard.press("Escape");
  assert.equal((await voices())[6].stops.length, 2);

  await page.reload();
  await action("perform").click();
  assert.match(await pad(0).innerText(), /Singer pickup.*Ch 10/s);
  assert.equal(await dialog.getByLabel("Cue BPM").inputValue(), "120");
  await pad(0).press("Enter");
  assert.equal((await voices())[0].hz, pitch(72));
  if (process.argv.includes("--screenshots")) {
    await button("Close").click();
    await selectBar(3);
    await action("savePad").click();
    await dialog.getByLabel("Cue name").fill("Final verse cue");
    await dialog.screenshot({ path: "docs/images/melody-pad-setup.png" });
  }
  assert.deepEqual(errors, []);
  console.log("Live pads played at the entered tempo, preserved held notes, and restored after reload");
} finally {
  await browser?.close();
  await server.httpServer.close();
}
