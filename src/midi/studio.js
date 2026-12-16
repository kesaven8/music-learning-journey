import { Capacitor, registerPlugin } from "@capacitor/core";
export const native = Capacitor.isNativePlatform();
const Studio = registerPlugin("Studio");
export function receiveShares(callback) {
  if (native) Studio.addListener("sharedText", ({ text }) => callback(text));
}
export async function openVideo(id) {
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id)) throw Error("Invalid video ID");
  if (native) return Studio.openVideo({ id });
  window.open(
    "https://www.youtube.com/watch?v=" + id,
    "_blank",
    "noopener,noreferrer",
  );
}
export function playback(active) {
  if (native) Studio.playback({ active }).catch(console.error);
}
export async function deliver(name, bytes) {
  if (native) {
    await Studio.create({ name });
    for (let i = 0; i < bytes.length; i += 32768) {
      const part = bytes.subarray(i, i + 32768);
      await Studio.write({
        chunk: btoa(String.fromCharCode(...part)),
        last: i + part.length === bytes.length,
      });
    }
  } else {
    const link = document.createElement("a");
    link.download = name;
    link.href = URL.createObjectURL(
      new Blob([bytes], { type: "application/octet-stream" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
}
export function preferences(input = {}) {
  return {
    history: Array.isArray(input.history)
      ? input.history.filter(
          (e) =>
            e &&
            typeof e.type === "string" &&
            Number.isInteger(e.key) &&
            typeof e.day === "string",
        )
      : [],
    compact: !!input.compact,
    delay: Math.max(0, Math.min(500, Number(input.delay) || 0)),
    zoom: Math.min(3, Math.max(0.6, Number(input.zoom) || 1)),
    height: Math.max(180, Math.min(700, Number(input.height) || 320)),
    collapsed: !!input.collapsed,
  };
}

let midiAccess, subscription, connecting;
let deviceName = "";
const active = new Set();
export const midiName = () => deviceName;

export async function connectMidi(note, changed) {
  if (deviceName) return deviceName;
  connecting ??= openMidi(note, changed).finally(() => {
    connecting = null;
  });
  return connecting;
}

async function openMidi(note, changed) {
  function receive([status, n, v], timestamp) {
    const command = status & 240;
    if (command !== 144 && command !== 128) return;
    const velocity = command === 144 ? v : 0;
    const channel = status & 15;
    const key = channel * 128 + n;
    if (velocity) active.add(key);
    else active.delete(key);
    note(n, velocity, timestamp, channel);
  }
  function disconnect() {
    deviceName = "";
    for (const key of active) note(key % 128, 0, undefined, Math.floor(key / 128));
    active.clear();
  }
  if (native) {
    if (!subscription) {
      subscription = await Studio.addListener("midi", ({ status, n, v, removed }) => {
        if (removed) {
          disconnect();
          changed(true);
        } else receive([status, n, v]);
      });
    }
    deviceName = (await Studio.connectMidi()).name || "MIDI keyboard";
    return deviceName;
  }
  if (!navigator.requestMIDIAccess)
    throw Error("MIDI needs a compatible browser on localhost or HTTPS.");
  midiAccess ??= await navigator.requestMIDIAccess();
  const bind = () => {
    const inputs = [...midiAccess.inputs.values()].filter(
      (input) => input.state !== "disconnected",
    );
    inputs.forEach((input) => {
      input.onmidimessage = (event) => receive(event.data, event.timeStamp);
    });
    deviceName = inputs.map((input) => input.name || "MIDI keyboard").join(", ");
    return inputs;
  };
  midiAccess.onstatechange = (event) => {
    if (event.port?.type === "output") return;
    const disconnected = event.port?.state === "disconnected";
    if (disconnected) {
      event.port.onmidimessage = null;
      disconnect();
    }
    bind();
    changed(disconnected);
  };
  const devices = bind();
  if (!devices.length) throw Error("Connect a MIDI keyboard and retry.");
  return deviceName;
}
