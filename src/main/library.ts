import { factDocuments } from '../shared/facts';
import { serviceDocuments, serviceIdentity, servicesError, servicesOf, type StoredServices } from '../shared/service';

import { configure, photoPublicId, signedUrl, uploadedPhotoIds } from './cloudinary';
import { syncRates } from './quotes';
import { mutate, patch, query } from './sanity';
import { markChanged, readPlain } from './settings';

import type {
  Category,
  CategoryService,
  EditTarget,
  Fact,
  Library,
  Photo,
  PhotoPatch,
  PhotoRow,
  Project,
  ShotData,
} from '../shared/api';

/**
 * The library: categories, projects and photos from Sanity, plus whether each
 * photo is in Cloudinary and signed URLs to show it. Same documents as the site
 * (lina-nieto, scripts/sanity/content.mjs): category-<id>, photo-<key>,
 * project-<slug>.
 */
const LIBRARY_QUERY = `{
  "categories": *[_type == "category"] | order(order asc) {
    _id, key, "slug": slug.current, label, title, voice, intro, order, service, services
  },
  "projects": *[_type == "project"] | order(order asc) {
    _id, "slug": slug.current, order, "categoryId": category._ref, title, subtitle, summary,
    "facts": facts[label != "Fotos"]{ label, value },
    "coverKey": cover->key,
    "gallery": gallery[]{ _key, "keys": photos[]->key },
    "preview": preview[]{ _key, "keys": photos[]->key },
    "blueToColorKey": blueToColor->key
  },
  "photos": *[_type == "photo"] | order(title asc) {
    _id, key, file, width, height, title, description, region, latitude, longitude, altitude, camera, shotOriginal,
    "watermark": coalesce(watermark, true),
    "provisional": coalesce(provisional, false)
  }
}`;

type RawRow = { _key: string; keys?: Array<string | null> | null };

type RawCategory = Omit<Category, 'services'> & StoredServices;

type RawProject = Omit<Project, 'photoKeys' | 'facts' | 'gallery' | 'preview' | 'blueToColorKey'> & {
  facts?: Array<Partial<Record<keyof Fact, string | null>>> | null;
  gallery?: Array<RawRow> | null;
  preview?: Array<RawRow> | null;
  blueToColorKey?: string | null;
};

type RawPhoto = Omit<Photo, 'status' | 'changed' | 'thumbUrl' | 'previewUrl'>;

/** Drops the nulls GROQ returns for missing fields. */
const clean = <T extends object>(value: T): T =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null)) as T;

/** Rows with the keys of photos that still exist (a deleted photo's reference resolves to null). */
const rowsOf = (rows?: Array<RawRow> | null): Array<PhotoRow> =>
  (rows ?? []).map(({ _key, keys }) => ({
    _key,
    keys: (keys ?? []).filter((k): k is string => typeof k === 'string'),
  }));

/** Cover, gallery and preview photos, in that order and without repeats (the project page order first). */
const projectKeys = ({ coverKey, gallery, preview }: RawProject) => {
  const all = [coverKey, ...rowsOf(gallery).flatMap(r => r.keys), ...rowsOf(preview).flatMap(r => r.keys)];

  return all.filter((key, i): key is string => typeof key === 'string' && all.indexOf(key) === i);
};

export const loadLibrary = async (): Promise<Library> => {
  const warnings: Array<string> = [];
  const raw = await query<{ categories: Array<RawCategory>; projects: Array<RawProject>; photos: Array<RawPhoto> }>(
    LIBRARY_QUERY,
  );

  let uploaded: Set<string> | null = null;

  try {
    if (await configure()) uploaded = await uploadedPhotoIds();
    else warnings.push('Cloudinary no está configurado: las fotos se muestran sin imagen.');
  } catch (error) {
    warnings.push(`No se pudo leer Cloudinary: ${(error as Error).message}`);
  }

  const { changed, unpublished } = await readPlain();
  const stale = new Set(changed);
  const photos: Array<Photo> = raw.photos.map(p => {
    const photo = clean(p);
    const inCloudinary = uploaded?.has(photoPublicId(photo.file)) ?? false;

    return {
      ...photo,
      status: inCloudinary ? 'uploaded' : 'missing',
      changed: inCloudinary && stale.has(photo._id),
      // A photo without watermark only exists as lina_page; the rest never get an unwatermarked URL.
      thumbUrl: inCloudinary ? signedUrl(photo.file, photo.watermark ? 'lina_small' : 'lina_page') : null,
      previewUrl: inCloudinary ? signedUrl(photo.file, photo.watermark ? 'lina_thumb' : 'lina_page') : null,
    };
  });

  const categories = raw.categories.map(({ service, services, ...c }) => ({
    ...clean(c),
    services: servicesOf({ service, services }),
  }));

  try {
    await syncRates(categories);
  } catch (error) {
    warnings.push(`No se pudieron actualizar los servicios del Cotizador: ${(error as Error).message}`);
  }

  return {
    categories,
    projects: raw.projects.map(p => ({
      ...clean(p),
      facts: (p.facts ?? []).map(f => ({ label: f.label ?? '', value: f.value ?? '' })),
      coverKey: p.coverKey ?? null,
      gallery: rowsOf(p.gallery),
      preview: rowsOf(p.preview),
      blueToColorKey: p.blueToColorKey ?? null,
      photoKeys: projectKeys(p),
    })),
    photos,
    loadedAt: new Date().toISOString(),
    warnings,
    unpublished: unpublished.length,
  };
};

const SHOT_FIELDS = ['camera', 'latitude', 'longitude', 'altitude'] as const satisfies Array<keyof ShotData>;

/**
 * Before the first edit of a photo's shot data, whichever form it comes from, its values become `shotOriginal`: it
 * goes in the same mutation as the edit, and never replaces one that is already there.
 */
const originalShot = async (id: string, changes: PhotoPatch): Promise<{ shotOriginal?: ShotData }> => {
  if (!SHOT_FIELDS.some(name => name in changes)) return {};

  const saved = await query<(ShotData & { hasOriginal: boolean }) | null>(
    '*[_id == $id][0]{ camera, latitude, longitude, altitude, "hasOriginal": defined(shotOriginal) }',
    { id },
  );

  if (!saved) throw new Error('La foto ya no existe en Sanity.');

  const { hasOriginal, ...shot } = saved;

  return hasOriginal ? {} : { shotOriginal: clean(shot) };
};

/** The services of every category, by its ID, as they are in Sanity now. */
const savedServices = async () => {
  const saved = await query<Array<StoredServices & { _id: string }>>(
    '*[_type == "category"]{ _id, service, services }',
  );

  return new Map(saved.map(category => [category._id, servicesOf(category)]));
};

/**
 * Saves the whole lists of services of some categories, in one transaction, and leaves nothing in the old `service`.
 * The site's build needs at least one service on and no two with the same title, so that is checked here too.
 */
const saveServices = async (
  saved: Map<string, Array<CategoryService>>,
  changed: Map<string, Array<CategoryService>>,
) => {
  const others = [...saved].filter(([id]) => !changed.has(id)).flatMap(([, services]) => services);
  const next = [...changed.values()].flat();

  if (![...others, ...next].some(service => service.enabled)) {
    throw new Error('Tiene que quedar al menos un servicio en el portafolio: muestra otro antes de quitar este.');
  }

  const error = servicesError(
    next,
    others.map(service => service.title),
  );

  if (error) throw new Error(error);

  await mutate(
    [...changed].map(([id, services]) => ({
      patch: services.length
        ? { id, set: { services: serviceDocuments(services) }, unset: ['service'] }
        : { id, unset: ['service', 'services'] },
    })),
  );
};

const moveService = async (fromId: string, toId: string, service: CategoryService) => {
  const saved = await savedServices();
  const from = saved.get(fromId);
  const to = saved.get(toId);

  if (!to || !from?.some(s => s.key === service.key)) {
    throw new Error('El servicio o la categoría ya no están en Sanity: recarga e intenta de nuevo.');
  }

  await saveServices(
    saved,
    new Map([
      [fromId, from.filter(s => s.key !== service.key)],
      [toId, [...to, { ...service, key: serviceIdentity(fromId, service.key) }]],
    ]),
  );
};

/** Saves one edit in Sanity and reads the library again. */
export const edit = async (target: EditTarget) => {
  if (target.type === 'project') {
    const { categoryId, facts, ...fields } = target.patch;

    await patch(target.id, {
      ...fields,
      ...(categoryId ? { category: { _type: 'reference', _ref: categoryId } } : {}),
      ...(facts ? { facts: factDocuments(facts) } : {}),
    });
  } else if (target.type === 'category') {
    const { services, ...fields } = target.patch;

    if (services) await saveServices(await savedServices(), new Map([[target.id, services]]));

    if (Object.keys(fields).length) await patch(target.id, fields);
  } else if (target.type === 'service') {
    await moveService(target.id, target.toId, target.service);
  } else {
    await patch(target.id, target.patch, await originalShot(target.id, target.patch));

    // A new watermark choice leaves the photo's versions stale until they are made again.
    if (target.patch.watermark !== undefined) await markChanged([target.id], true);
  }

  return loadLibrary();
};
