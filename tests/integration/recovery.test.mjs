import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { database } from "../../src/storage/database.ts";
import { blank, library } from "../../src/theory/music.js";
import { pack, unpack } from "../../src/storage/archive.js";
import { duplicateSection } from "../../src/arrangement/sections.ts";
import { musicXML, midiFile } from "../../src/notation/score.js";
import midi from "@tonejs/midi";

test("project archives restore melody pads and reject duplicate MIDI bindings", async () => {
  const song = library(0);
  const pad = {
    name: "Singer pickup",
    notes: [{ n: 72, t: 0, d: 1.5 }],
    binding: { channel: 9, note: 36 },
  };
  song.pads = [pad, ...Array(7).fill(null)];
  song.cueBpm = 120;
  song.monitorKeys = false;
  const exportProject = () => pack([song], [], {}, 0, false);
  const { projects: [restored] } = unpack(await exportProject());
  assert.deepEqual(restored.pads, song.pads);
  assert.equal(restored.cueBpm, 120);
  assert.equal(restored.monitorKeys, false);
  song.pads[1] = { ...pad, name: "Second cue" };
  const invalid = await exportProject();
  assert.throws(() => unpack(invalid), /Invalid or unsupported Cadence archive/);
});

test("v1 upgrade, serialized edits, ten snapshots, draft recovery and write conflict", async () => {
  const song = library(0);
  song.goals = { intro: { target: 96 } };
  song.versions = [library(1)];
  song.recording=new File(['fixture'],'source.wav')
  await new Promise((resolve, reject) => {
    const req = indexedDB.open("cadence", 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore("studio");
      store.put([song], "songs");
      store.put([blank("Deleted")], "trash");
      store.put([{ name: "Existing" }], "patterns");
      store.put({ delay: 45 }, "preferences");
    };
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
  const states = [];
  const db = await database((x) => states.push(x));
  const data = db.initial;
  const project = data.songs[0];
  assert.equal(data.trash[0].name, "Deleted");
  assert.equal(data.patterns[0].name, "Existing");
  assert.equal(data.preferences.delay, 45);
  assert.deepEqual(project.goals, song.goals);
  assert.equal(project.versions.length, 1);
  const other = await database(() => {});
  const jobs = [];
  for (let i = 0; i < 14; i++) {
    project.name = "Revision " + i;
    jobs.push(db.write(data));
  }
  await Promise.all(jobs);
  assert.equal(states.at(-1), "Saved");
  const history = await db.history(project.id);
  assert.equal(history.length, 10);
  assert.equal(await history[0].project.recording.text(),'fixture')
  assert.deepEqual(
    history.map((x) => x.project.name),
    Array.from({ length: 10 }, (_, i) => "Revision " + (12 - i)),
  );
  await assert.rejects(other.write(other.initial), /another tab/);
  await assert.rejects(other.checkpoint(blank('Stale take')), /another tab/);
  other.close();
  await db.checkpoint(blank("Draft"));
  db.close();
  const reopened = await database(() => {});
  assert.equal(reopened.initial.draft.name, "Draft");
  assert.equal(reopened.initial.songs[0].name, "Revision 13");
  await reopened.write(reopened.initial, [], true);
  reopened.close();
  const verified = await database(() => {});
  assert.equal(verified.initial.draft, undefined);
  verified.close();
});
test("failed transaction leaves the committed project intact and allows retry",async t=>{
 const states=[]
 const store=await database(status=>states.push(status))
 const data=store.initial
 const previous=data.songs[0].name
 data.songs[0].name='After retry'
 const put=IDBObjectStore.prototype.put
 const fault=t.mock.method(IDBObjectStore.prototype,'put',function(value,key){
   const r=put.call(this,value,key)
   if(this.name==='studio'&&key==='version')this.transaction.abort()
   return r
 })
 await assert.rejects(store.write(data))
 assert.equal(states.at(-1),'Save failed')
 fault.mock.restore()
 const reader=await database(()=>{})
 assert.equal(reader.initial.songs[0].name,previous)
 reader.close()
 await store.write(data)
 assert.equal(states.at(-1),'Saved')
 store.close()
})
test("partial loop trims crossing notes and produces a restorable archive", async () => {
  const p = blank();
  p.parts[1] = [{ t: 1, d: 3, n: 60 }];
  duplicateSection(p, 2, 3.25);
  assert.equal(p.bars, 5);
  assert.deepEqual(p.parts[1].at(-1), { t: 16, d: 1.25, n: 60 });
  p.recording = new File([new Uint8Array([1, 2, 3, 4])], "sample.wav");
  p.original = 96;
  const bytes = await pack([p], [], {}, 0, true);
  const saved = unpack(bytes).projects[0];
  assert.deepEqual(await saved.recording.bytes(), await p.recording.bytes());
  assert.deepEqual(saved.parts, p.parts);
  bytes[38] ^= 1;
  assert.throws(() => unpack(bytes));
});
test("score and MIDI preserve the edit and cross-bar ties", () => {
  const p = blank();
  p.parts[1] = [{ n: 64, t: 3, d: 2.5 }];
  const xml = musicXML(p);
  assert.match(xml, /<tie type="start"/);
  assert.match(xml, /<tie type="stop"/);
  assert.match(xml, /<dot\/>/);
  const file = new midi.Midi(midiFile(p));
  const note = file.tracks.flatMap((t) => t.notes)[0];
  assert.equal(note.midi, 64);
  assert.equal(note.durationTicks / file.header.ppq, 2.5);
});
