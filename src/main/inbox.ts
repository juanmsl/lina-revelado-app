import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';

import { app, dialog, nativeImage, type BrowserWindow } from 'electron';

import { takeShot } from '../shared/shot';

import { appendToGallery } from './arrange';
import { uploadPhoto } from './cloudinary';
import { insertProject } from './create';
import { readShotData } from './exif';
import { loadLibrary } from './library';
import { mutate, query } from './sanity';
import { markChanged } from './settings';

import type { ImportResult, InboxItem, InboxPatch, NewProject, Progress } from '../shared/api';

/**
 * "03 · Sin organizar": photos imported into the app and not uploaded yet.
 *
 * Importing makes a web copy of each photo, like the site asks for (JPEG, at
 * most 3000 px on the long side and under 10 MB, Cloudinary's limit on the
 * free plan), in the app's data folder (imports/). The list lives in
 * inbox.json. Uploading sends the copy to Cloudinary with its versions,
 * creates the photo in Sanity (photo-<key>) and adds it to a project.
 */
const MAX_SIDE = 3000;
const MAX_BYTES = 10 * 1024 * 1024;

const dir = () => join(app.getPath('userData'), 'imports');
const listFile = () => join(app.getPath('userData'), 'inbox.json');

export const readInbox = async (): Promise<Array<InboxItem>> => {
  try {
    return JSON.parse(await readFile(listFile(), 'utf8'));
  } catch {
    return [];
  }
};

const writeInbox = async (items: Array<InboxItem>) => {
  await mkdir(dir(), { recursive: true });
  await writeFile(listFile(), `${JSON.stringify(items, null, 2)}\n`);

  return items;
};

/** "Río Amazonas (2).JPG" → "rio-amazonas-2". */
const kebab = (name: string) =>
  basename(name, extname(name))
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'foto';

/** "rio-amazonas-2" → "rioAmazonas2", the photo key the site uses. */
const camel = (name: string) => {
  const key = name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

  return /^[a-z]/.test(key) ? key : `foto${key}`;
};

/** A name not used by any photo in Sanity or in the inbox: river-sunset, river-sunset-2… */
const uniqueName = (wanted: string, taken: Set<string>) => {
  let name = wanted;

  for (let n = 2; taken.has(name) || taken.has(camel(name)); n++) name = `${wanted}-${n}`;

  taken.add(name);
  taken.add(camel(name));

  return name;
};

/** The web copy: JPEG, at most 3000 px on the long side, lowering the quality until it is under 10 MB. */
const webCopy = (path: string) => {
  const image = nativeImage.createFromPath(path);

  if (image.isEmpty()) return null;

  const { width, height } = image.getSize();
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const resized =
    scale < 1
      ? image.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'best' })
      : image;
  let jpeg = resized.toJPEG(90);

  for (let quality = 84; jpeg.length > MAX_BYTES && quality >= 60; quality -= 8) jpeg = resized.toJPEG(quality);

  const thumb = resized.resize({ width: 360, quality: 'good' }).toJPEG(72);

  return {
    jpeg,
    size: resized.getSize(),
    thumb: `data:image/jpeg;base64,${thumb.toString('base64')}`,
  };
};

/** Opens the file picker and imports the chosen photos. */
export const importPhotos = async (win: BrowserWindow): Promise<ImportResult> => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: 'Importar fotos',
    buttonLabel: 'Importar',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Fotos (JPG o PNG)', extensions: ['jpg', 'jpeg', 'png'] }],
  });

  return importPaths(canceled ? [] : filePaths);
};

/** Imports photos by path (picked, or dropped on the window). Files that are not JPG or PNG are skipped. */
export const importPaths = async (filePaths: Array<string>): Promise<ImportResult> => {
  const inbox = await readInbox();

  if (filePaths.length === 0) return { inbox, skipped: [] };

  const existing = await query<Array<{ key: string; file: string }>>('*[_type == "photo"]{ key, file }');
  const taken = new Set([
    ...existing.flatMap(p => [p.key, kebab(p.file)]),
    ...inbox.flatMap(i => [i.key, kebab(i.file)]),
  ]);
  const skipped: Array<string> = [];

  await mkdir(dir(), { recursive: true });

  for (const path of filePaths) {
    const copy = /\.(jpe?g|png)$/i.test(path) ? webCopy(path) : null;

    if (!copy || copy.jpeg.length > MAX_BYTES) {
      skipped.push(basename(path));

      continue;
    }

    const name = uniqueName(kebab(path), taken);
    const file = `${name}.jpg`;
    const shot = await readShotData(path);

    await writeFile(join(dir(), file), copy.jpeg);
    inbox.push({
      id: randomUUID(),
      sourceName: basename(path),
      file,
      key: camel(name),
      width: copy.size.width,
      height: copy.size.height,
      bytes: copy.jpeg.length,
      thumb: copy.thumb,
      title: '',
      description: '',
      region: '',
      watermark: true,
      ...(Object.keys(shot).length && { shot }),
    });
  }

  return { inbox: await writeInbox(inbox), skipped };
};

export const updateInboxItem = async (id: string, { name, ...patch }: InboxPatch & { error?: string }) => {
  const inbox = await readInbox();
  const item = inbox.find(i => i.id === id);

  if (!item) return inbox;

  Object.assign(item, patch);

  if (name !== undefined && kebab(name) !== kebab(item.file)) {
    const existing = await query<Array<{ key: string; file: string }>>('*[_type == "photo"]{ key, file }');
    const taken = new Set([
      ...existing.flatMap(p => [p.key, kebab(p.file)]),
      ...inbox.filter(i => i.id !== id).flatMap(i => [i.key, kebab(i.file)]),
    ]);
    const unique = uniqueName(kebab(name), taken);
    const file = `${unique}.jpg`;

    await rename(join(dir(), item.file), join(dir(), file));
    item.file = file;
    item.key = camel(unique);
  }

  return writeInbox(inbox);
};

export const removeInboxItems = async (ids: Array<string>) => {
  const inbox = await readInbox();

  for (const item of inbox.filter(i => ids.includes(i.id))) await rm(join(dir(), item.file), { force: true });

  return writeInbox(inbox.filter(i => !ids.includes(i.id)));
};

/** Adds a photo at the end of a project's gallery: next to the last photo when its row has one, else in a new row. */
const addToProject = async (projectId: string, photoId: string) => {
  await mutate([await appendToGallery(projectId, photoId)]);
};

/**
 * Uploads inbox photos one by one: Cloudinary (original and versions), then
 * the photo in Sanity, then its place in the project. A photo that fails stays
 * in the inbox with its error; the rest go on.
 */
export const uploadInbox = async (
  ids: Array<string>,
  projectId: string | null,
  newProject: NewProject | null,
  send: (p: Progress) => void,
) => {
  // A new project is created with the first photo that uploads (it needs a cover); the rest go to its gallery.
  let target = projectId;

  const inbox = await readInbox();
  const missing = inbox.filter(i => ids.includes(i.id) && (!i.title.trim() || !i.description.trim()));

  if (missing.length) {
    throw new Error(`Faltan título o descripción en: ${missing.map(i => i.file).join(', ')}.`);
  }

  for (const item of inbox.filter(i => ids.includes(i.id))) {
    const progress = (stage: Progress['stage'], message: string) =>
      send({ task: 'upload', id: item.id, stage, message });

    try {
      await updateInboxItem(item.id, { error: undefined });
      const photoId = `photo-${item.key}`;
      const taken = await query<number>('count(*[_type == "photo" && (_id == $id || file == $file)])', {
        id: photoId,
        file: item.file,
      });

      // Never overwrite the file of a photo that is already in Sanity.
      if (taken > 0) throw new Error(`Ya existe una foto llamada ${item.file}: cámbiale el nombre.`);

      progress('running', 'Subiendo a Cloudinary y generando versiones');

      const path = join(dir(), item.file);

      await stat(path);

      const { width, height } = await uploadPhoto(path, item.file, item.watermark);

      progress('running', 'Guardando en Sanity');
      await mutate([
        {
          create: {
            _id: photoId,
            _type: 'photo',
            key: item.key,
            file: item.file,
            width,
            height,
            title: item.title.trim(),
            description: item.description.trim(),
            ...(item.region.trim() ? { region: item.region.trim() } : {}),
            ...item.shot,
            shotOriginal: item.shot ?? {},
            watermark: item.watermark,
            provisional: false,
          },
        },
      ]);

      if (target) await addToProject(target, photoId);
      else if (newProject) target = await insertProject(newProject, [photoId]);

      await removeInboxItems([item.id]);
      progress('done', 'Lista');
    } catch (error) {
      const message = (error as Error).message;

      await updateInboxItem(item.id, { error: message });
      progress('error', message);
    }
  }

  return { inbox: await readInbox(), library: await loadLibrary() };
};

/**
 * Picks a file for a photo that already exists in Sanity and uploads it under
 * the photo's own name (first upload, or a replacement that purges the cached
 * versions). Updates its size in Sanity. A replacement (`replace`) also takes the new file's shot data, as current and
 * original values; when the file brings none (an export without EXIF), the photo keeps what it had.
 */
export const uploadFileFor = async (
  win: BrowserWindow,
  photoId: string,
  replace: boolean,
  send: (p: Progress) => void,
) => {
  const photo = await query<{ file: string; watermark: boolean | null } | null>('*[_id == $id][0]{ file, watermark }', {
    id: photoId,
  });

  if (!photo) throw new Error('La foto ya no existe en Sanity.');

  const { canceled, filePaths } = await dialog.showOpenDialog(win, {
    title: `Archivo para ${photo.file}`,
    buttonLabel: 'Subir',
    properties: ['openFile'],
    filters: [{ name: 'Fotos (JPG o PNG)', extensions: ['jpg', 'jpeg', 'png'] }],
  });

  if (canceled || !filePaths[0]) return null;

  const copy = webCopy(filePaths[0]);

  if (!copy) throw new Error('No se pudo leer el archivo. Exporta la foto como JPG o PNG.');

  const progress = (stage: Progress['stage'], message: string) => send({ task: 'upload', id: photoId, stage, message });
  const shot = replace ? await readShotData(filePaths[0]) : {};
  const temp = join(dir(), `replace-${randomUUID()}.jpg`);

  try {
    await mkdir(dir(), { recursive: true });
    await writeFile(temp, copy.jpeg);
    progress('running', `Subiendo ${photo.file}`);

    const { width, height } = await uploadPhoto(temp, photo.file, photo.watermark ?? true);

    const taken = takeShot(shot);

    await mutate([
      {
        patch: {
          id: photoId,
          set: { width, height, ...taken.set },
          ...(taken.unset.length && { unset: taken.unset }),
        },
      },
    ]);
    await markChanged([photoId], false);
    progress('done', `${photo.file} subida`);
  } catch (error) {
    progress('error', (error as Error).message);
    throw error;
  } finally {
    await rm(temp, { force: true });
  }

  return loadLibrary();
};
