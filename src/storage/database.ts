export interface MusicalEvent {
  t: number;
  n: number;
  d: number;
  q?: string;
  i?: number;
  velocity?: number;
  accent?: boolean;
  uncertain?: boolean;
}
export interface MelodyPad {
  name: string;
  notes: MusicalEvent[];
  binding?: { channel: number; note: number };
}
export interface Project {
  pads?: (MelodyPad | null)[];
  cueBpm?: number;
  monitorKeys?: boolean;
  id?: string;
  name: string;
  key: number;
  minor: boolean;
  bpm: number;
  meter: number;
  bars: number;
  parts: [MusicalEvent[], MusicalEvent[], MusicalEvent[], MusicalEvent[]];
  recording?: File;
  versions: Project[];
  goals: Record<string, unknown>;
}
interface State {
  songs: Project[];
  trash: Project[];
  current: number;
  patterns: unknown[];
  preferences: Record<string, unknown>;
}
interface Snapshot {
  at: number;
  project: Project;
}
type Status = "Saving…" | "Saved" | "Save failed";
const id = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) =>
    n.toString(16).padStart(8, "0"),
  ).join("");
function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
function complete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error || Error("Storage transaction aborted"));
  });
}
function identify(state: State) {
  const seen = new Set<string>();
  for (const song of [...state.songs, ...state.trash]) {
    if (!song.id || seen.has(song.id) || !/^[a-f0-9]{32}$/.test(song.id))
      song.id = id();
    seen.add(song.id);
  }
  return {
    songs: state.songs.map((s) => s.id!),
    trash: state.trash.map((s) => s.id!),
    current: state.current,
  };
}
export async function database(status: (message: Status) => void, blocked?:()=>void) {
  const opening = indexedDB.open("cadence", 2);
  opening.onblocked=()=>blocked?.()
  opening.onupgradeneeded = () => {
    const db = opening.result;
    const meta = db.objectStoreNames.contains("studio")
      ? opening.transaction!.objectStore("studio")
      : db.createObjectStore("studio");
    const items = db.createObjectStore("projects");
    db.createObjectStore("history");
    const legacy = meta.get("songs");
    legacy.onsuccess = () => {
      if (!legacy.result) return;
      const trash = meta.get("trash");
      trash.onsuccess = () => {
        const state = {
          songs: legacy.result,
          trash: trash.result || [],
          current: 0,
        } as State;
        const catalog = identify(state);
        for (const item of [...state.songs, ...state.trash])
          items.put(item, item.id!);
        meta.put(catalog, "catalog");
        meta.delete("songs");
        meta.delete("trash");
      };
    };
  };
  const db = await request(opening);
  db.onversionchange = () => db.close();
  const init = db.transaction(["studio", "projects"]);
  const meta = init.objectStore("studio");
  const [catalog, rows, patterns, preferences, current, draft, version] =
    await Promise.all([
      request(meta.get("catalog")),
      request(init.objectStore("projects").getAll()),
      request(meta.get("patterns")),
      request(meta.get("preferences")),
      request(meta.get("current")),
      request(meta.get("draft")),
      request(meta.get("version")),
    ]);
  let revision: number = version || 0;
  const conflictError=()=>Error("Library changed in another tab. Export your work, then reload.")
  const byId = new Map<string, Project>(rows.map((p: Project) => [p.id!, p]));
  const resolve = (keys: string[]) =>
    keys.map((key) => {
      const project = byId.get(key);
      if (!project) throw Error("Missing project in library");
      return project;
    });
  const initial = {
    songs: catalog ? resolve(catalog.songs) : undefined,
    trash: catalog ? resolve(catalog.trash) : [],
    patterns: patterns || [],
    preferences,
    current: current ?? catalog?.current,
    draft,
  };
  let queue = Promise.resolve(),
    sequence = 0;
  const signatures = new Map<string, string>();
  const captured = new WeakMap<Project, { song: Project; signature: string }>();
  const fingerprints = new WeakMap<object, string>();
  function fingerprint(project: Project) {
    const { recording, versions, ...content } = project;
    // Immutable attachments are tracked by metadata. The editor replaces attachments on import.
    const media = recording && [
      recording.name,
      recording.size,
      recording.lastModified,
    ];
    const value = JSON.stringify([content, versions, media]);
    fingerprints.set(project, value);
    return value;
  }
  for (const row of rows) signatures.set(row.id, fingerprint(row));
  function enqueue(task: () => Promise<void>) {
    const token = ++sequence;
    status("Saving…");
    const result = queue.then(task);
    queue = result.then(
      () => {
        if (sequence === token) status("Saved");
      },
      () => {
        if (sequence === token) status("Save failed");
      },
    );
    return result;
  }
  function write(
    data: State,
    dirty: Project[] = data.songs,
    clearDraft = false,
  ) {
    const catalog = identify(data);
    const records = [...data.songs, ...data.trash];
    const keys = new Set(records.map((x) => x.id!));
    const touched = new Set(dirty);
    const candidates = records.map((song) => {
      const signature =
        touched.has(song) || !fingerprints.has(song)
          ? fingerprint(song)
          : fingerprints.get(song)!;
      let entry = captured.get(song);
      if (entry?.signature !== signature) {
        entry = { song: structuredClone(song), signature };
        captured.set(song, entry);
      }
      return entry;
    });
    const settings = structuredClone({
      preferences: data.preferences,
      patterns: data.patterns,
      current: data.current,
    });
    return enqueue(async () => {
      const changes = candidates.filter(
        ({ song, signature }) => signatures.get(song.id!) !== signature,
      );
      const tx = db.transaction(["studio", "projects", "history"], "readwrite");
      const done = complete(tx);
      const meta = tx.objectStore("studio"),
        items = tx.objectStore("projects"),
        history = tx.objectStore("history");
      const check = meta.get("version");
      let conflict = false;
      check.onsuccess = () => {
        if ((check.result || 0) !== revision) {
          conflict = true;
          tx.abort();
          return;
        }
        for (const key of signatures.keys())
          if (!keys.has(key)) {
            items.delete(key);
            history.delete(key);
          }
        for (const { song } of changes) {
          const key = song.id!;
          const old = items.get(key);
          old.onsuccess = () => {
            if (!old.result) return;
            const prior = history.get(key);
            prior.onsuccess = () => {
              const snapshot = {
                at: Date.now(),
                // An attachment stays with its project ID. Reuse it on recovery.
                project: { ...old.result, recording:undefined, versions: [] },
              };
              history.put(
                [snapshot, ...(prior.result || [])].slice(0, 10),
                key,
              );
            };
          };
          items.put(song, key);
        }
        meta.put(catalog, "catalog");
        for (const [key, value] of Object.entries(settings))
          meta.put(value, key);
        meta.put(revision + 1, "version");
        if (clearDraft) meta.delete("draft");
      };
      try {
        await done;
      } catch (err) {
        if (conflict)throw conflictError()
        throw err;
      }
      revision++;
      for (const key of signatures.keys())
        if (!keys.has(key)) signatures.delete(key);
      for (const { song, signature } of changes)
        signatures.set(song.id!, signature);
    });
  }
  function checkpoint(take?: Project) {
    const copy=structuredClone(take)
    return enqueue(async () => {
      const tx = db.transaction("studio", "readwrite"),
        store = tx.objectStore("studio");
      const done=complete(tx)
      const check=store.get("version")
      let conflict=false
      check.onsuccess=()=>{
        if((check.result??0)!==revision){conflict=true;tx.abort();return}
        if(copy)store.put(copy,"draft")
        else store.delete("draft")
        store.put(revision+1,"version")
      }
      try{await done}catch(err){if(conflict)throw conflictError();throw err}
      revision++
    });
  }
  return {
    initial,
    write,
    checkpoint,
    flush: () => queue,
    close: () => db.close(),
    async history(key: string): Promise<Snapshot[]> {
      await queue;
      const tx=db.transaction(["projects","history"])
      const [song,edits]=await Promise.all([request(tx.objectStore('projects').get(key)),request(tx.objectStore('history').get(key))])
      if(song?.recording)for(const entry of edits||[])entry.project.recording=song.recording
      return edits||[]
    },
  };
}
