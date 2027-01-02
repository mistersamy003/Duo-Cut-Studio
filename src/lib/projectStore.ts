// Projets multiples dans IndexedDB, médias importés inclus (les URL blob: meurent au rechargement).
import type { ProjectState } from "../types/editor";

export interface ProjectMeta { id: string; name: string; updatedAt: number; scenes: number; aspectRatio: string }
interface Row extends ProjectMeta { json: string; media: string[] }

export const CURRENT_KEY = "duo-cut-studio-current";
const keyOfUrl = new Map<string, string>(); // URL blob de la session -> clé stable du média
const saved = new Set<string>();

let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise((ok, ko) => {
    const r = indexedDB.open("duo-cut-studio", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("projects", { keyPath: "id" });
      r.result.createObjectStore("media");
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  }));

async function run<T>(store: string, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const tx = (await db()).transaction(store, mode);
  return new Promise((ok, ko) => {
    const req = op(tx.objectStore(store));
    tx.oncomplete = () => ok(req.result as T);
    tx.onerror = tx.onabort = () => ko(tx.error);
  });
}

export const newId = () => `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export async function saveProject(id: string, project: ProjectState): Promise<void> {
  const urls = new Set<string>();
  const json = JSON.stringify(project, (_k, v) => {
    if (typeof v !== "string" || !v.startsWith("blob:")) return v;
    urls.add(v);
    if (!keyOfUrl.has(v)) keyOfUrl.set(v, v);
    return keyOfUrl.get(v);
  });
  for (const url of urls) {
    const key = keyOfUrl.get(url)!;
    if (saved.has(key)) continue;
    const blob = await fetch(url).then((r) => r.blob()).catch(() => null);
    if (!blob) continue; // média déjà perdu avant cette version
    await run("media", "readwrite", (s) => s.put(blob, key));
    saved.add(key);
  }
  const row: Row = {
    id, json, media: [...urls].map((u) => keyOfUrl.get(u)!),
    name: project.projectName, updatedAt: Date.now(),
    scenes: project.scenes.length, aspectRatio: project.aspectRatio,
  };
  await run("projects", "readwrite", (s) => s.put(row));
}

export async function loadProject(id: string): Promise<ProjectState | null> {
  const row = await run<Row | undefined>("projects", "readonly", (s) => s.get(id));
  if (!row) return null;
  const urlOfKey = new Map<string, string>();
  for (const key of row.media) {
    const blob = await run<Blob | undefined>("media", "readonly", (s) => s.get(key));
    if (!blob) continue;
    const url = URL.createObjectURL(blob);
    urlOfKey.set(key, url);
    keyOfUrl.set(url, key);
    saved.add(key);
  }
  return JSON.parse(row.json, (_k, v) => (typeof v === "string" ? urlOfKey.get(v) ?? v : v));
}

export async function listProjects(): Promise<ProjectMeta[]> {
  const rows = await run<Row[]>("projects", "readonly", (s) => s.getAll());
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function deleteProject(id: string): Promise<void> {
  const rows = await run<Row[]>("projects", "readonly", (s) => s.getAll());
  const kept = new Set(rows.filter((r) => r.id !== id).flatMap((r) => r.media));
  for (const key of rows.find((r) => r.id === id)?.media ?? []) {
    if (kept.has(key)) continue;
    await run("media", "readwrite", (s) => s.delete(key));
    saved.delete(key);
  }
  await run("projects", "readwrite", (s) => s.delete(id));
}
