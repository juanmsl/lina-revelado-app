import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { app } from 'electron';

/**
 * How each Sanity document was at the last publication (option A of "Publish review" in docs/decisions.md).
 *
 * The first time the app writes a document after a publication, `sanity.ts` saves it here as it was just before
 * that write: `null` when it did not exist yet. 06 · Publicar compares it with the current document and
 * "Descartar" writes it back. A successful deploy drops the snapshots it published.
 *
 * Kept in the app's data folder (snapshots.json), next to settings.json: only this Mac knows them.
 */
export type Doc = Record<string, unknown> & { _id: string; _type: string };

export type Snapshot = { doc: Doc | null; at: string };

const file = () => join(app.getPath('userData'), 'snapshots.json');

export const readSnapshots = async (): Promise<Record<string, Snapshot>> => {
  try {
    return JSON.parse(await readFile(file(), 'utf8'));
  } catch {
    return {};
  }
};

const writeSnapshots = async (snapshots: Record<string, Snapshot>) => {
  await mkdir(app.getPath('userData'), { recursive: true });
  await writeFile(file(), `${JSON.stringify(snapshots, null, 2)}\n`, { mode: 0o600 });
};

/**
 * Saves the documents about to be written, unless they already have a snapshot. Documents already pending
 * without one (changed before snapshots existed, or with the file lost) are left alone: their current state is
 * not what the site shows, so it must not pass for "before".
 */
export const rememberBefore = async (
  ids: Array<string>,
  pending: Array<string>,
  fetchDocs: (ids: Array<string>) => Promise<Array<Doc>>,
) => {
  const snapshots = await readSnapshots();
  const missing = [...new Set(ids)].filter(id => !snapshots[id] && !pending.includes(id));

  if (!missing.length) return;

  const docs = new Map((await fetchDocs(missing)).map(doc => [doc._id, doc]));
  const at = new Date().toISOString();

  for (const id of missing) snapshots[id] = { doc: docs.get(id) ?? null, at };

  await writeSnapshots(snapshots);
};

/** Sets or replaces snapshots (undo puts the "before" back). */
export const setSnapshots = async (entries: Record<string, Snapshot>) =>
  writeSnapshots({ ...(await readSnapshots()), ...entries });

export const dropSnapshots = async (ids: Array<string>) => {
  if (!ids.length) return;

  const snapshots = await readSnapshots();

  for (const id of ids) delete snapshots[id];

  await writeSnapshots(snapshots);
};
