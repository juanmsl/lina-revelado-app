import { randomUUID } from 'node:crypto';

import { factDocuments } from '../shared/facts';

import { loadLibrary } from './library';
import { mutate, query } from './sanity';

import type { NewCategory, NewProject } from '../shared/api';

/**
 * New projects and categories, with the same IDs and fields as the site
 * (lina-nieto, scripts/sanity/content.mjs): project-<slug> and category-<id>.
 */

const newKey = () => randomUUID().replaceAll('-', '').slice(0, 12);

/** "Café de origen" → "cafe-de-origen". */
const slugify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

/** The slug, or the slug with a number when it is taken. */
const freeSlug = (base: string, taken: Set<string>) => {
  let slug = base;

  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

  return slug;
};

const ref = (id: string) => ({ _type: 'reference', _ref: id });

/**
 * Creates a project at the end of the list. The site's build fails on a project
 * without cover, title, subtitle or summary, so it always starts with photos: the first is its cover and all
 * of them fill its gallery, two per row.
 */
export const insertProject = async (project: NewProject, photoIds: Array<string>) => {
  const title = project.title.trim();
  const subtitle = project.subtitle.trim();
  const summary = project.summary.trim();

  if (!title || !subtitle || !summary) throw new Error('El proyecto necesita título, subtítulo y resumen.');

  if (!photoIds.length) throw new Error('El proyecto necesita al menos una foto para su portada.');

  const facts = factDocuments(project.facts);
  const base = slugify(title);

  if (!base) throw new Error('El título necesita letras o números.');

  const existing = await query<{ slugs: Array<string>; order: number | null; category: string | null }>(
    `{
      "slugs": *[_type == "project"].slug.current,
      "order": *[_type == "project"] | order(order desc)[0].order,
      "category": *[_id == $category && _type == "category"][0]._id
    }`,
    { category: project.categoryId },
  );

  if (!existing.category) throw new Error('La categoría ya no existe en Sanity.');

  const slug = freeSlug(base, new Set(existing.slugs));
  const gallery = [];

  for (let i = 0; i < photoIds.length; i += 2) {
    gallery.push({
      _key: newKey(),
      _type: 'photoRow',
      photos: photoIds.slice(i, i + 2).map(id => ({ _key: newKey(), ...ref(id) })),
    });
  }

  await mutate([
    {
      create: {
        _id: `project-${slug}`,
        _type: 'project',
        slug: { _type: 'slug', current: slug },
        order: (existing.order ?? -1) + 1,
        category: ref(project.categoryId),
        title,
        subtitle,
        summary,
        facts,
        preview: [],
        cover: ref(photoIds[0]),
        gallery,
      },
    },
  ]);

  return `project-${slug}`;
};

export const createProject = async (project: NewProject, photoIds: Array<string>) => {
  await insertProject(project, photoIds);

  return loadLibrary();
};

/** Creates a category at the end of the list. */
export const createCategory = async (category: NewCategory) => {
  const label = category.label.trim();
  const base = slugify(label);

  if (!base) throw new Error('La categoría necesita un nombre con letras o números.');

  const existing = await query<{ keys: Array<string>; order: number | null }>(`{
    "keys": *[_type == "category"].key,
    "order": *[_type == "category"] | order(order desc)[0].order
  }`);
  const key = freeSlug(base, new Set(existing.keys));
  const intro = category.intro?.trim();

  await mutate([
    {
      create: {
        _id: `category-${key}`,
        _type: 'category',
        key,
        slug: { _type: 'slug', current: key },
        label,
        title: category.title.trim() || label,
        voice: category.voice.trim(),
        ...(intro ? { intro } : {}),
        order: (existing.order ?? -1) + 1,
      },
    },
  ]);

  return loadLibrary();
};
