import { defineConfig } from "vite";
import { writeFileSync, readdirSync } from "node:fs";
export default defineConfig({
  build: { target: "esnext" },
  plugins: [
    {
      name: "offline",
      apply: "build",
      closeBundle() {
        let files = [
          "/",
          "/manifest.json",
          "/icon.svg",
          ...readdirSync("dist/assets").map((x) => "/assets/" + x),
        ];
        writeFileSync(
          "dist/sw.js",
          `
const version='cadence-${Date.now()}'
self.oninstall=e=>e.waitUntil(caches.open(version).then(cache=>cache.addAll(${JSON.stringify(files)})).then(()=>self.skipWaiting()))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('cadence-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>e.respondWith(caches.match(e.request,{ignoreVary:true}).then(hit=>hit||fetch(e.request)))`,
        );
      },
    },
  ],
});
