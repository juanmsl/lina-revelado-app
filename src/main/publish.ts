import { forgetUndo } from './changes';
import { configure, photoPublicId, regeneratePhoto, siteUrls, uploadedPhotoIds, photoVersions } from './cloudinary';
import { loadLibrary } from './library';
import { mutate, query } from './sanity';
import { markChanged, readPlain, readSecrets, updatePlain } from './settings';
import { dropSnapshots } from './snapshots';

import type { PhotoVersions, Progress, PublishResult } from '../shared/api';

type PhotoDoc = { _id: string; file: string; width: number; height: number; watermark: boolean | null };

const photoDoc = async (photoId: string) => {
  const photo = await query<PhotoDoc | null>('*[_id == $id][0]{ _id, file, width, height, watermark }', {
    id: photoId,
  });

  if (!photo) throw new Error('La foto ya no existe en Sanity.');

  return photo;
};

export const getVersions = async (photoId: string): Promise<PhotoVersions> => {
  const photo = await photoDoc(photoId);

  return photoVersions(photo.file, photo.watermark ?? true, photo.width, photo.height);
};

export const regenerate = async (photoId: string) => {
  const photo = await photoDoc(photoId);

  await regeneratePhoto(photo.file, photo.watermark ?? true);
  await markChanged([photoId], false);

  return getVersions(photoId);
};

/**
 * Regenerates the versions of every photo in Cloudinary, one by one (after a watermark change). The panel shows it as
 * one task, like deleting a selection: a line per photo would push the errors out of sight.
 */
export const regenerateAll = async (send: (p: Progress) => void) => {
  const progress = (stage: Progress['stage'], message: string) => send({ task: 'regenerate', stage, message });

  if (!(await configure())) throw new Error('Falta la CLOUDINARY_URL (Configuración).');

  const uploaded = await uploadedPhotoIds();
  const photos = (await query<Array<PhotoDoc>>('*[_type == "photo"]{ _id, file, width, height, watermark }')).filter(
    p => uploaded.has(photoPublicId(p.file)),
  );

  /** Files that could not be made again, by reason: Cloudinary usually refuses them all for the same one. */
  const failed = new Map<string, Array<string>>();

  for (const [i, photo] of photos.entries()) {
    progress('running', `${i + 1} de ${photos.length}: ${photo.file}`);

    try {
      await regeneratePhoto(photo.file, photo.watermark ?? true);
      await markChanged([photo._id], false);
    } catch (error) {
      const reason = (error as Error).message;

      failed.set(reason, [...(failed.get(reason) ?? []), photo.file]);
    }
  }

  if (failed.size) {
    const count = [...failed.values()].flat().length;
    const list = [...failed].map(([reason, files]) => `${reason} (${files.join(', ')})`).join(' · ');

    progress('error', `${count} de ${photos.length} fotos no se regeneraron: ${list}`);
  } else progress('done', `${photos.length} fotos regeneradas`);

  return loadLibrary();
};

/**
 * Publishing, so the site no longer needs CLOUDINARY_URL to build:
 *
 * 1. Signs every size of every photo in Cloudinary, the same URLs the site's
 *    build plugin would sign, and saves them in the photo's `urls` field in
 *    Sanity. A photo without a file in Cloudinary stops it before writing
 *    anything: it cannot have URLs, and the site's build fails without them.
 * 2. Calls the Vercel Deploy Hook, so the site rebuilds with the content as it
 *    is now. Its build reads the URLs from the content (lina-nieto, pnpm content).
 */
export const publish = async (send: (p: Progress) => void): Promise<PublishResult> => {
  const pending = (await readPlain()).unpublished;
  const step = (message: string) => send({ task: 'publish', stage: 'running', message });

  if (!(await configure())) throw new Error('Falta la CLOUDINARY_URL (Configuración).');

  step('Revisando las fotos en Cloudinary');

  const uploaded = await uploadedPhotoIds();
  const photos = await query<Array<PhotoDoc>>('*[_type == "photo"]{ _id, file, width, height, watermark }');
  const withoutFile = photos.filter(p => !uploaded.has(photoPublicId(p.file))).map(p => p.file);

  if (withoutFile.length) {
    const names =
      withoutFile.slice(0, 5).join(', ') + (withoutFile.length > 5 ? ` y ${withoutFile.length - 5} más` : '');

    throw new Error(
      withoutFile.length === 1
        ? `No se publicó nada: ${names} no tiene archivo en Cloudinary y el sitio no se puede construir sin él. Súbelo o elimina la foto.`
        : `No se publicó nada: ${withoutFile.length} fotos no tienen archivo en Cloudinary (${names}) y el sitio no se puede construir sin ellos. Súbelos o elimina esas fotos.`,
    );
  }

  step(`Firmando ${photos.length} fotos`);

  const mutations = photos.map(p => ({
    patch: { id: p._id, set: { urls: siteUrls(p.file, p.watermark ?? true) } },
  }));

  for (let i = 0; i < mutations.length; i += 100) await mutate(mutations.slice(i, i + 100), { publishing: true });

  const { deployHookUrl } = await readSecrets();
  let deployed = false;

  if (deployHookUrl) {
    step('Pidiendo a Vercel un despliegue nuevo');

    const response = await fetch(deployHookUrl, { method: 'POST' }).catch(() => null);

    if (!response?.ok) {
      throw new Error(
        `Las direcciones quedaron firmadas en Sanity, pero Vercel no aceptó el Deploy Hook${response ? ` (${response.status})` : ''}.`,
      );
    }

    deployed = true;
  }

  const publishedAt = new Date().toISOString();
  // Only a deploy puts the changes on the site; a change saved while publishing stays pending.
  const { unpublished } = await readPlain();

  await updatePlain({
    lastPublishedAt: publishedAt,
    lastPublishDeployed: deployed,
    ...(deployed ? { unpublished: unpublished.filter(id => !pending.includes(id)) } : {}),
  });

  // What the site now shows is the new "before" of every published document.
  if (deployed) await dropSnapshots(pending);

  forgetUndo();
  send({
    task: 'publish',
    stage: 'done',
    message: deployed ? 'Publicado: Vercel está construyendo el sitio' : 'Direcciones firmadas en Sanity',
  });

  return { signed: photos.length, deployed, publishedAt };
};
