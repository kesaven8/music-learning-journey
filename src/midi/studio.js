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

let midiAccess, subscription;
export async function connectMidi(note) {
  const active = new Set();
  const receive = ([status, n, v]) => {
    if ((status & 240) === 144 && v) active.add(n);
    else if ((status & 240) === 128 || (status & 240) === 144) active.delete(n);
    if ((status & 240) === 144) note(n, v);
    if ((status & 240) === 128) note(n, 0);
  };
  if (native) {
    if (!subscription)
      subscription = await Studio.addListener("midi", ({ status, n, v }) =>
        receive([status, n, v]),
      );
    return (await Studio.connectMidi()).name;
  }
  if (!navigator.requestMIDIAccess)
    throw Error("MIDI needs a compatible browser on localhost or HTTPS.");
  midiAccess ??= await navigator.requestMIDIAccess();
  const bind = () => {
    const inputs = [...midiAccess.inputs.values()];
    inputs.forEach((input) => (input.onmidimessage = (e) => receive(e.data)));
    return inputs;
  };
  midiAccess.onstatechange = (event) => {
    if (event.port?.state === "disconnected") {
      for (const n of active) note(n, 0);
      active.clear();
    }
    bind();
  };
  const devices = bind();
  if (!devices.length) throw Error("Connect a MIDI keyboard and retry.");
  return devices.map((x) => x.name).join(", ");
}
