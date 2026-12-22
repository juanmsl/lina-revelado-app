import { randomUUID } from 'node:crypto';

import { loadLibrary } from './library';
import { PROJECT_REFS, patchWithout, photosOf, type Referrer } from './project-patches';
import { mutate, query } from './sanity';

const newKey = () => randomUUID().replaceAll('-', '').slice(0, 12);

const projectRefs = async (projectId: string) => {
  const project = await query<Referrer | null>(`*[_id == $id && _type == "project"][0]{ ${PROJECT_REFS} }`, {
    id: projectId,
  });

  if (!project) throw new Error('El proyecto ya no existe en Sanity.');

  return project;
};

/**
 * The patch that adds a photo at the end of a project's gallery: next to the
 * last photo when its row has only one, else in a new row. A project without
 * cover gets this photo as its cover.
 */
export const appendToGallery = async (projectId: string, photoId: string) => {
  const project = await projectRefs(projectId);
  const ref = { _key: newKey(), _type: 'reference', _ref: photoId };
  const last = project.gallery?.at(-1);
  const insert =
    last && (last.refs?.length ?? 0) === 1
      ? { after: `gallery[_key=="${last._key}"].photos[-1]`, items: [ref] }
      : { after: 'gallery[-1]', items: [{ _key: newKey(), _type: 'photoRow', photos: [ref] }] };

  return {
    patch: {
      id: projectId,
      ifRevisionID: project._rev,
      setIfMissing: { gallery: [], ...(project.cover ? {} : { cover: { _type: 'reference', _ref: photoId } }) },
      insert,
    },
  };
};

/**
 * Moves a photo from one project to another (or adds it, when `fromId` is
 * null) in one Sanity transaction: it leaves the source's gallery, preview and
 * blue-to-color block and goes to the end of the target's gallery. The cover
 * of the source cannot move: the source would be left without one.
 */
export const movePhoto = async (photoId: string, fromId: string | null, toId: string) => {
  if (fromId === toId) return loadLibrary();

  const target = await projectRefs(toId);
  const mutations: Array<unknown> = [];

  if (fromId) {
    const source = await projectRefs(fromId);

    if (!photosOf(source).has(photoId)) throw new Error(`La foto ya no está en ${source.title ?? fromId}.`);

    if (source.cover === photoId) {
      throw new Error(`Es la portada de ${source.title ?? fromId}: elige otra portada antes de moverla.`);
    }

    mutations.push(patchWithout(source, [photoId], undefined));
  }

  if (!photosOf(target).has(photoId)) mutations.push(await appendToGallery(toId, photoId));

  if (mutations.length) await mutate(mutations as never);

  return loadLibrary();
};

/** Makes one of a project's photos its cover. */
export const setCover = async (projectId: string, photoId: string) => {
  const project = await projectRefs(projectId);

  if (!photosOf(project).has(photoId)) throw new Error(`La foto no está en ${project.title ?? projectId}.`);

  await mutate([
    { patch: { id: projectId, ifRevisionID: project._rev, set: { cover: { _type: 'reference', _ref: photoId } } } },
  ]);

  return loadLibrary();
};

/**
 * Saves a new order for a project's gallery. `photoIds` must hold the same
 * photos the gallery has. The rows keep their size (one or two photos) and
 * their keys; only which photo goes where changes, so the page keeps its rhythm.
 */
export const reorderGallery = async (projectId: string, photoIds: Array<string>) => {
  const project = await query<{
    _rev: string;
    title?: string;
    gallery: Array<{ _key: string; photos: Array<{ _key: string; _ref: string }> | null }> | null;
  } | null>(
    '*[_id == $id && _type == "project"][0]{ _rev, title, "gallery": gallery[]{ _key, photos[]{ _key, _ref } } }',
    {
      id: projectId,
    },
  );

  if (!project) throw new Error('El proyecto ya no existe en Sanity.');

  const rows = (project.gallery ?? []).map(row => ({ ...row, photos: row.photos ?? [] }));
  const current = rows.flatMap(row => row.photos);
  const sameSet =
    current.length === photoIds.length && [...current.map(p => p._ref)].sort().join() === [...photoIds].sort().join();

  if (!sameSet) throw new Error(`La galería de ${project.title ?? projectId} cambió: recarga y vuelve a ordenarla.`);

  // Each photo keeps its own item key; the queue hands them out in the new order.
  const queue = photoIds.map(id => {
    const index = current.findIndex(p => p._ref === id);

    return current.splice(index, 1)[0];
  });
  const gallery = rows.map(row => ({
    _key: row._key,
    _type: 'photoRow',
    photos: row.photos.map(() => {
      const item = queue.shift()!;

      return { _key: item._key, _type: 'reference', _ref: item._ref };
    }),
  }));

  await mutate([{ patch: { id: projectId, ifRevisionID: project._rev, set: { gallery } } }]);

  return loadLibrary();
};
