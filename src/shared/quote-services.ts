import { newService } from './quote-templates.ts';
import { FIRST_KEY, serviceIdentity } from './service.ts';

import type { Category } from './api';
import type { ServiceRates } from './quotes';

/**
 * The Cotizador's services are the ones in Sanity, shown on the site or not: they give the name and the photo. Tarifas
 * keeps the rest (concepts, defaults, PDF texts) on this computer, linked by `categoryId` and `serviceKey`.
 */
export type ServiceCategory = Pick<Category, '_id' | 'key' | 'label' | 'services'>;

/**
 * The service of Sanity a template is linked to, the same after it moves to another category. Links made when a category
 * had only one have no key.
 */
export const linkOf = ({ categoryId, serviceKey }: Pick<ServiceRates, 'categoryId' | 'serviceKey'>) =>
  categoryId ? serviceIdentity(categoryId, serviceKey ?? FIRST_KEY) : null;

/** The built-in services (before they came from Sanity) that each category takes over, with their quotes. */
const BUILT_IN: Record<string, string> = {
  landscape: 'paisaje',
  architecture: 'arquitectura',
  people: 'retrato',
  fashion: 'moda',
  product: 'producto',
};

/** "Bodas" and "boda" are the same name. */
const nameKey = (name: string) =>
  name.trim().toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu, '').replace(/s$/, '');

/** `id`, or `id` with a number when another template has it. */
const freeId = (id: string, taken: Set<string>) => {
  let candidate = id;

  for (let n = 2; taken.has(candidate); n += 1) candidate = `${id}-${n}`;

  return candidate;
};

/**
 * Tarifas with the services of Sanity first, in their order there. Each takes its own template, else one that no
 * service of Sanity has (the built-in one of its category, or one with its name, even if its service was deleted), else
 * a new empty one. The rest stay stored with `offered: false`, so their templates and quotes are never lost. With no
 * service in Sanity, nothing changes.
 */
export const syncServices = (stored: Array<ServiceRates>, categories: Array<ServiceCategory>): Array<ServiceRates> => {
  const all = categories.flatMap(category =>
    category.services
      // The only service a category had before could be off and empty.
      .filter(service => service.enabled || service.title.trim())
      .map(service => ({ category, service, link: { categoryId: category._id, serviceKey: service.key } })),
  );

  if (!all.length) return stored;

  const inSanity = new Set(all.map(({ link }) => linkOf(link)));
  const free = stored.filter(service => !inSanity.has(linkOf(service)));
  const ids = new Set(stored.map(service => service.id));

  const offered = all.map(({ category, service, link }) => {
    const first = service.key === FIRST_KEY;
    const name = service.title.trim() || category.label;
    const names = (first ? [name, category.label] : [name]).map(nameKey);
    const own = stored.find(s => linkOf(s) === linkOf(link));
    const adopted =
      own ??
      free.find(s => first && !s.categoryId && s.id === BUILT_IN[category.key]) ??
      free.find(s => names.includes(nameKey(s.name)));

    if (adopted) {
      if (!own) free.splice(free.indexOf(adopted), 1);

      return { ...adopted, name, ...link, offered: true };
    }

    const id = freeId(first ? category.key : `${category.key}-${service.key}`, ids);

    ids.add(id);

    return { ...newService(id, name), ...link };
  });
  const taken = new Set(offered.map(service => service.id));

  return [...offered, ...stored.filter(s => !taken.has(s.id)).map(s => ({ ...s, offered: false }))];
};

/** The services as every list of the Cotizador shows them: by name, not in the site's order. */
export const byName = (services: Array<ServiceRates>): Array<ServiceRates> =>
  [...services].sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base', numeric: true }));

/** What Tarifas edits of a service; the rest comes from Sanity. */
export const templateOf = ({ groups, defaults, intro, conditions }: ServiceRates) => ({
  groups,
  defaults,
  intro,
  conditions,
});

/** `services` with the templates of `edited`, matched by ID. */
export const withTemplates = (services: Array<ServiceRates>, edited: Array<ServiceRates>) =>
  services.map(service => {
    const next = edited.find(s => s.id === service.id);

    return next ? { ...service, ...templateOf(next) } : service;
  });
