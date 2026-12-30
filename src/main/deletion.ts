import { configure, deletePhotoFiles } from './cloudinary';
import { errorText } from './cloudinary-error';
import { loadLibrary } from './library';
import { PROJECT_REFS, deletionMutations, type Referrer } from './project-patches';
import { mutate, query } from './sanity';

import type { DeleteResult, Progress } from '../shared/api';

// With an array, references() matches the documents that point to any of the photos.
const REFERRERS = `*[references($ids)]{ ${PROJECT_REFS} }`;

/**
 * Deletes one or several photos, in this order:
 *
 * 1. Sanity, in one transaction for all of them: the photos leave every project
 *    that uses them (and a project whose cover is one of them gets
 *    `newCovers[projectId]`), and their documents photo-<key> are deleted.
 *    Sanity applies all of it or nothing, so a failure never leaves part of the
 *    selection deleted or a project pointing to a photo that is gone.
 * 2. Cloudinary, photo by photo: the original and its versions (purged from the
 *    CDN). A failure does not stop the rest: the photos are already out of the
 *    site, and the result lists the files left behind.
 */
export const deletePhotos = async (
  photoIds: Array<string>,
  newCovers: Record<string, string>,
  send: (p: Progress) => void,
): Promise<DeleteResult> => {
  const ids = [...new Set(photoIds)];

  if (!ids.length) throw new Error('No hay fotos para eliminar.');

  const one = ids.length === 1;
  // Without an ID the panel shows the whole selection as a single task.
  const progress = (stage: Progress['stage'], message: string) =>
    send({ task: 'delete', ...(one && { id: ids[0] }), stage, message });
  const found = await query<Array<{ _id: string; file: string }>>('*[_id in $ids]{ _id, file }', { ids });
  const files = ids.map(id => found.find(p => p._id === id)?.file).filter((file): file is string => Boolean(file));

  if (files.length < ids.length) {
    throw new Error(
      one
        ? 'La foto ya no existe en Sanity.'
        : `${ids.length - files.length} de las ${ids.length} fotos ya no existen en Sanity: recarga y vuelve a seleccionarlas.`,
    );
  }

  progress('running', `Quitando ${one ? files[0] : `${ids.length} fotos`} de sus proyectos`);

  try {
    await mutate(deletionMutations(ids, await query<Array<Referrer>>(REFERRERS, { ids }), newCovers));
  } catch (error) {
    const message = (error as Error).message;

    progress('error', message);
    throw new Error(message);
  }

  const cloudinaryErrors: DeleteResult['cloudinaryErrors'] = [];

  for (const [i, file] of files.entries()) {
    progress('running', one ? `Borrando ${file} de Cloudinary` : `Borrando ${i + 1} de ${files.length} de Cloudinary`);

    try {
      if (!(await configure())) {
        throw new Error('Cloudinary no está configurado: el original y sus versiones siguen allí.');
      }

      await deletePhotoFiles(file);
    } catch (error) {
      cloudinaryErrors.push({ file, message: errorText(error) });
    }
  }

  const left = cloudinaryErrors.length;

  if (one) {
    if (left) progress('error', `Eliminada de Sanity, pero no de Cloudinary: ${cloudinaryErrors[0].message}`);
    else progress('done', `${files[0]} eliminada`);
  } else if (left) {
    const list = cloudinaryErrors.map(e => `${e.file} (${e.message})`).join(', ');

    progress(
      'error',
      `${files.length} fotos eliminadas de Sanity; ${left} ${left === 1 ? 'sigue' : 'siguen'} en Cloudinary: ${list}`,
    );
  } else progress('done', `${files.length} fotos eliminadas`);

  return { library: await loadLibrary(), cloudinaryErrors };
};

export const deletePhoto = (photoId: string, newCovers: Record<string, string>, send: (p: Progress) => void) =>
  deletePhotos([photoId], newCovers, send);
