import type { ExperimentMeta } from "../types/domain";

/**
 * Folders the user has opened, kept in IndexedDB so they survive reloads.
 * "folders" holds a small summary per folder plus its directory handle (to re-read it);
 * "data" holds the parsed experiments (to reopen instantly without touching disk).
 */
export interface SavedFolder {
  id: string;
  name: string;
  /** user-given name shown instead of the folder name. */
  label?: string;
  handle?: FileSystemDirectoryHandle;
  experimentCount: number;
  iterationCount: number;
  savedAt: number;
  /** when the folder was last read from disk; selecting it does not change this. */
  readAt?: number;
  /** only used to reopen the last folder after a reload; not shown. */
  lastOpenedAt: number;
}

declare global {
  interface FileSystemHandle {
    queryPermission?: (opts?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
    requestPermission?: (opts?: { mode?: "read" | "readwrite" }) => Promise<PermissionState>;
  }
}

const DB_NAME = "woolmilk-visualizer";
const DB_VERSION = 1;
const FOLDERS = "folders";
const DATA = "data";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(FOLDERS)) db.createObjectStore(FOLDERS, { keyPath: "id" });
        if (!db.objectStoreNames.contains(DATA)) db.createObjectStore(DATA);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    // let a later call retry if IndexedDB was unavailable (private window, blocked storage).
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** in the order they were first added; opening or re-reading a folder does not move it. */
export async function listSavedFolders(): Promise<SavedFolder[]> {
  const db = await openDb();
  const all = await request(db.transaction(FOLDERS).objectStore(FOLDERS).getAll() as IDBRequest<SavedFolder[]>);
  return all.sort((a, b) => a.savedAt - b.savedAt);
}

export async function loadSavedExperiments(id: string): Promise<ExperimentMeta[] | undefined> {
  const db = await openDb();
  return request(db.transaction(DATA).objectStore(DATA).get(id) as IDBRequest<ExperimentMeta[] | undefined>);
}

/** reuses the entry of the same folder on disk, so reloading a folder replaces it instead of duplicating. */
async function findExisting(handle: FileSystemDirectoryHandle): Promise<SavedFolder | undefined> {
  for (const f of await listSavedFolders()) {
    if (f.name !== handle.name) continue;
    if (!f.handle) return f;
    try {
      if (await f.handle.isSameEntry(handle)) return f;
    } catch {
      // stale handle: treat as a different folder
    }
  }
  return undefined;
}

export async function saveFolder(
  handle: FileSystemDirectoryHandle,
  experiments: ExperimentMeta[]
): Promise<SavedFolder> {
  const existing = await findExisting(handle);
  const now = Date.now();
  const folder: SavedFolder = {
    id: existing?.id ?? crypto.randomUUID(),
    name: handle.name,
    label: existing?.label,
    handle,
    experimentCount: experiments.length,
    iterationCount: experiments.reduce((acc, e) => acc + e.iterations.length, 0),
    savedAt: existing?.savedAt ?? now,
    readAt: now,
    lastOpenedAt: now,
  };
  const db = await openDb();
  const tx = db.transaction([FOLDERS, DATA], "readwrite");
  tx.objectStore(FOLDERS).put(folder);
  tx.objectStore(DATA).put(experiments, folder.id);
  await done(tx);
  return folder;
}

export async function touchFolder(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readwrite");
  const store = tx.objectStore(FOLDERS);
  const folder = await request(store.get(id) as IDBRequest<SavedFolder | undefined>);
  if (folder) store.put({ ...folder, lastOpenedAt: Date.now() });
  await done(tx);
}

/** forgets the folder in this browser only; nothing on disk is touched. */
export async function removeSavedFolder(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([FOLDERS, DATA], "readwrite");
  tx.objectStore(FOLDERS).delete(id);
  tx.objectStore(DATA).delete(id);
  await done(tx);
}

/** asks for read access again if the browser dropped it; must run from a click. */
export async function ensureReadPermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  if (!handle.queryPermission || !handle.requestPermission) return true;
  if ((await handle.queryPermission({ mode: "read" })) === "granted") return true;
  return (await handle.requestPermission({ mode: "read" })) === "granted";
}

/** sets the display name; folder names like "results" are rarely unique. */
export async function renameSavedFolder(id: string, label: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readwrite");
  const store = tx.objectStore(FOLDERS);
  const folder = await request(store.get(id) as IDBRequest<SavedFolder | undefined>);
  if (folder) store.put({ ...folder, label: label.trim() || undefined });
  await done(tx);
}

export function folderTitle(f: SavedFolder): string {
  return f.label ?? f.name;
}
