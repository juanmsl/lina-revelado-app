import { markUnpublished, readPlain, readSecrets } from './settings';
import { rememberBefore, type Doc } from './snapshots';

import type { CheckResult } from '../shared/api';

/**
 * Sanity through its HTTP API (no SDK): GROQ queries and mutations on the
 * dataset the site reads (lina-nieto, scripts/sanity/content.mjs). The app
 * writes straight to the published documents: there is no Studio and no
 * drafts, and the site picks the change up on its next build.
 */
const API_VERSION = '2025-02-19';

type Mutation = Record<string, unknown>;

const connection = async () => {
  const [{ sanityProjectId, sanityDataset }, { sanityToken }] = await Promise.all([readPlain(), readSecrets()]);

  if (!sanityProjectId) throw new Error('Falta el ID del proyecto de Sanity (Configuración).');

  return {
    base: `https://${sanityProjectId}.api.sanity.io/v${API_VERSION}/data`,
    dataset: sanityDataset || 'production',
    token: sanityToken,
    projectId: sanityProjectId,
  };
};

/** fetch with a readable error when there is no connection at all. */
const request = async (url: URL, init?: RequestInit) => {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error('No hay conexión con Sanity. Revisa el internet y vuelve a intentar.');
  }
};

const failure = async (response: Response) => {
  const body = await response.text();

  try {
    const { error } = JSON.parse(body);

    return new Error(`Sanity (${response.status}): ${error?.description ?? error?.message ?? body.slice(0, 200)}`);
  } catch {
    return new Error(`Sanity (${response.status}): ${body.slice(0, 200)}`);
  }
};

export const query = async <T>(groq: string, params: Record<string, unknown> = {}): Promise<T> => {
  const { base, dataset, token } = await connection();
  const url = new URL(`${base}/query/${dataset}`);

  url.searchParams.set('query', groq);

  for (const [name, value] of Object.entries(params)) url.searchParams.set(`$${name}`, JSON.stringify(value));

  url.searchParams.set('perspective', 'published');

  const response = await request(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

  if (!response.ok) throw await failure(response);

  return (await response.json()).result as T;
};

/** IDs of the documents a set of mutations touches (create*, patch or delete). */
const touchedIds = (mutations: Array<Mutation>) =>
  mutations.flatMap(m =>
    Object.values(m).flatMap(body => {
      const { _id, id } = (body ?? {}) as { _id?: unknown; id?: unknown };
      const value = _id ?? id;

      return typeof value === 'string' ? [value] : [];
    }),
  );

/**
 * Applies mutations to the published documents. Every change is remembered as not yet on the site until the next
 * publication, and the first write to a document after a publication saves how it was (snapshots.ts), so 06 ·
 * Publicar can show and discard it. `publishing` marks the publication's own writes and `untracked` the writes of
 * "Descartar"/"Deshacer", which manage both themselves.
 */
export const mutate = async (
  mutations: Array<Mutation>,
  { dryRun = false, publishing = false, untracked = false } = {},
) => {
  const { base, dataset, token } = await connection();
  const tracked = !dryRun && !publishing && !untracked;

  if (!token) throw new Error('Falta el token de Sanity para guardar cambios (Configuración).');

  if (tracked) {
    await rememberBefore(touchedIds(mutations), (await readPlain()).unpublished, ids =>
      query<Array<Doc>>('*[_id in $ids]', { ids }),
    );
  }

  const url = new URL(`${base}/mutate/${dataset}`);

  url.searchParams.set('returnIds', 'true');

  if (dryRun) url.searchParams.set('dryRun', 'true');

  const response = await request(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mutations }),
  });

  if (!response.ok) throw await failure(response);

  const result = await response.json();

  if (tracked) await markUnpublished(touchedIds(mutations));

  return result;
};

/**
 * Sets the given fields; empty strings, null and undefined remove the field instead. `missing` is only written when
 * the document does not have those fields yet.
 */
export const patch = (id: string, fields: Record<string, unknown>, missing: Record<string, unknown> = {}) => {
  const set: Record<string, unknown> = {};
  const unset: Array<string> = [];

  for (const [name, value] of Object.entries(fields)) {
    if (value === undefined || value === null || value === '') unset.push(name);
    else set[name] = value;
  }

  return mutate([
    {
      patch: {
        id,
        ...(Object.keys(missing).length ? { setIfMissing: missing } : {}),
        ...(Object.keys(set).length ? { set } : {}),
        ...(unset.length ? { unset } : {}),
      },
    },
  ]);
};

/** The checks shown in Configuración → Contenido del sitio. */
export const checkSanity = async (): Promise<CheckResult> => {
  const checks: CheckResult['checks'] = [];

  try {
    const { projectId, dataset } = await connection();
    const counts = await query<{ categories: number; projects: number; photos: number }>(
      '{ "categories": count(*[_type == "category"]), "projects": count(*[_type == "project"]), "photos": count(*[_type == "photo"]) }',
    );

    checks.push({ label: 'Lectura', ok: true, detail: `${projectId} / ${dataset}` });
    checks.push({
      label: 'Contenido',
      ok: counts.photos > 0,
      detail: `${counts.categories} categorías · ${counts.projects} proyectos · ${counts.photos} fotos`,
    });
  } catch (error) {
    checks.push({ label: 'Lectura', ok: false, detail: (error as Error).message });

    return { ok: false, checks };
  }

  try {
    // A dry run writes nothing: it only proves the token can write to the dataset.
    await mutate([{ createOrReplace: { _id: 'revelado-check', _type: 'reveladoCheck' } }], { dryRun: true });
    checks.push({ label: 'Escritura', ok: true, detail: 'el token puede guardar cambios' });
  } catch (error) {
    checks.push({ label: 'Escritura', ok: false, detail: (error as Error).message });
  }

  return { ok: checks.every(c => c.ok), checks };
};
