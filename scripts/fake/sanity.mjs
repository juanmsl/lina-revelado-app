/**
 * Sanity's HTTP API in memory: GROQ queries (groq-js, Sanity's own evaluator) and the mutations the app sends, applied
 * as one transaction. Like the real one it refuses a stale `ifRevisionID`, an existing `create` and a reference to a
 * document that is gone. Anything it does not know fails loudly instead of passing for real behavior.
 */
import { randomUUID } from 'node:crypto';

import { evaluate, parse } from 'groq-js';

class SanityError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** `gallery[_key=="a"].photos[-1]` → ['gallery', { by: '_key', value: 'a' }, 'photos', -1]. */
const segmentsOf = path => {
  const segments = [];
  const pattern = /([A-Za-z_]\w*)|\[(-?\d+)\]|\[(\w+)=="([^"]*)"\]|\./y;

  while (pattern.lastIndex < path.length) {
    const at = pattern.lastIndex;
    const match = pattern.exec(path);

    if (!match) throw new SanityError(400, `Fake Sanity: path not supported: ${path} (at ${at})`);

    if (match[1]) segments.push(match[1]);
    else if (match[2]) segments.push(Number(match[2]));
    else if (match[3]) segments.push({ by: match[3], value: match[4] });
  }

  return segments;
};

/** Where a segment points inside its parent: a field name or an array index (-1 when nothing matches). */
const locate = (parent, segment) => {
  if (typeof segment === 'string') return segment;

  if (!Array.isArray(parent)) return -1;

  if (typeof segment === 'number') return segment < 0 ? parent.length + segment : segment;

  return parent.findIndex(item => item?.[segment.by] === segment.value);
};

const parentOf = (doc, segments) =>
  segments.slice(0, -1).reduce((value, segment) => value?.[locate(value, segment)], doc);

const setPath = (doc, path, value) => {
  const segments = segmentsOf(path);
  const parent = parentOf(doc, segments);

  if (parent === undefined || parent === null) throw new SanityError(400, `Fake Sanity: nothing at ${path}`);

  parent[locate(parent, segments.at(-1))] = structuredClone(value);
};

const unsetPath = (doc, path) => {
  const segments = segmentsOf(path);
  const parent = parentOf(doc, segments);

  if (parent === undefined || parent === null) return;

  const at = locate(parent, segments.at(-1));

  if (!Array.isArray(parent)) delete parent[at];
  else if (at >= 0) parent.splice(at, 1);
};

const insertAfter = (doc, { after, items, ...rest }) => {
  if (!after || Object.keys(rest).length) throw new SanityError(400, 'Fake Sanity: only insert.after is supported');

  const segments = segmentsOf(after);
  const parent = parentOf(doc, segments);

  if (!Array.isArray(parent)) throw new SanityError(400, `Fake Sanity: no array at ${after}`);

  parent.splice(locate(parent, segments.at(-1)) + 1, 0, ...structuredClone(items));
};

const PATCH_KEYS = new Set(['id', 'ifRevisionID', 'setIfMissing', 'set', 'unset', 'insert']);

const applyPatch = (docs, body) => {
  const unknown = Object.keys(body).filter(key => !PATCH_KEYS.has(key));

  if (unknown.length) throw new SanityError(400, `Fake Sanity: patch not supported: ${unknown.join(', ')}`);

  const doc = docs.get(body.id);

  if (!doc) throw new SanityError(404, `The document with the ID "${body.id}" was not found`);

  if (body.ifRevisionID && body.ifRevisionID !== doc._rev) {
    throw new SanityError(409, `The document "${body.id}" has a different revision`);
  }

  for (const [path, value] of Object.entries(body.setIfMissing ?? {})) doc[path] ??= structuredClone(value);

  for (const [path, value] of Object.entries(body.set ?? {})) setPath(doc, path, value);

  for (const path of body.unset ?? []) unsetPath(doc, path);

  if (body.insert) insertAfter(doc, body.insert);

  return body.id;
};

const applyOne = (docs, mutation) => {
  const [[kind, body]] = Object.entries(mutation);

  switch (kind) {
    case 'create':
      if (docs.has(body._id)) throw new SanityError(409, `Document "${body._id}" already exists`);

      docs.set(body._id, structuredClone(body));

      return body._id;
    case 'createOrReplace':
      docs.set(body._id, structuredClone(body));

      return body._id;
    case 'createIfNotExists':
      if (!docs.has(body._id)) docs.set(body._id, structuredClone(body));

      return body._id;
    case 'delete':
      docs.delete(body.id);

      return body.id;
    case 'patch':
      return applyPatch(docs, body);
    default:
      throw new SanityError(400, `Fake Sanity: mutation not supported: ${kind}`);
  }
};

const refsIn = value => {
  if (!value || typeof value !== 'object') return [];

  return [...(typeof value._ref === 'string' ? [value._ref] : []), ...Object.values(value).flatMap(refsIn)];
};

export const fakeSanity = initial => {
  const stamp = doc => ({
    _createdAt: new Date().toISOString(),
    ...doc,
    _rev: randomUUID(),
    _updatedAt: new Date().toISOString(),
  });
  let docs = new Map(initial.map(doc => [doc._id, stamp(doc)]));

  const query = async (groq, params) =>
    (await evaluate(parse(groq, { params }), { dataset: [...docs.values()], params })).get();

  const mutate = (mutations, dryRun) => {
    const next = structuredClone(docs);
    const ids = [...new Set(mutations.map(mutation => applyOne(next, mutation)))];

    for (const doc of next.values()) {
      const missing = refsIn(doc).find(id => !next.has(id));

      if (missing) throw new SanityError(409, `Document "${doc._id}" references "${missing}", which does not exist`);
    }

    for (const id of ids) if (next.has(id)) next.set(id, stamp(next.get(id)));

    if (!dryRun) docs = next;

    return { transactionId: randomUUID(), results: ids.map(id => ({ id })) };
  };

  /** Answers one request of the app, or null when the path is not Sanity's. */
  const handle = async (url, init) => {
    const [, action] = /\/data\/(query|mutate)\//.exec(url.pathname) ?? [];

    try {
      if (action === 'query') {
        const params = Object.fromEntries(
          [...url.searchParams]
            .filter(([name]) => name.startsWith('$'))
            .map(([name, v]) => [name.slice(1), JSON.parse(v)]),
        );

        return Response.json({ result: await query(url.searchParams.get('query'), params) });
      }

      if (action === 'mutate') {
        return Response.json(mutate(JSON.parse(init.body).mutations, url.searchParams.get('dryRun') === 'true'));
      }

      throw new SanityError(400, `Fake Sanity: ${url.pathname} is not supported`);
    } catch (error) {
      return Response.json({ error: { description: error.message } }, { status: error.status ?? 400 });
    }
  };

  return { handle, documents: () => [...docs.values()] };
};
