import { newService } from './quote-templates.ts';

import type { Category } from './api';
import type { ServiceRates } from './quotes';

/**
 * The Cotizador's services are the categories offered as a service in Sanity (Revelado's "Ofrecer como servicio"):
 * they give the name, the photo and the order. Tarifas keeps the rest (concepts, defaults, PDF texts) on this
 * computer, linked by `categoryId`.
 */
export type ServiceCategory = Pick<Category, '_id' | 'key' | 'label' | 'service'>;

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

/**
 * Tarifas with the services of Sanity: the offered ones first, in the order of the categories. A category takes its
 * own service, else one not linked yet (the built-in one, or one with its name), else a new empty one. The rest stay
 * stored with `offered: false`, so their templates and quotes are never lost. With no service in Sanity, nothing
 * changes.
 */
export const syncServices = (stored: Array<ServiceRates>, categories: Array<ServiceCategory>): Array<ServiceRates> => {
  const enabled = categories.filter(category => category.service.enabled);

  if (!enabled.length) return stored;

  const free = stored.filter(service => !service.categoryId);
  const ids = new Set(stored.map(service => service.id));

  const offered = enabled.map(category => {
    const name = category.service.title.trim() || category.label;
    const names = [name, category.label].map(nameKey);
    const found =
      stored.find(service => service.categoryId === category._id) ??
      free.find(service => service.id === BUILT_IN[category.key]) ??
      free.find(service => names.includes(nameKey(service.name)));

    if (found && free.includes(found)) free.splice(free.indexOf(found), 1);

    const service = found ?? newService(ids.has(category.key) ? category._id : category.key, name);

    return { ...service, name, categoryId: category._id, offered: true };
  });
  const taken = new Set(offered.map(service => service.id));

  return [...offered, ...stored.filter(s => !taken.has(s.id)).map(s => ({ ...s, offered: false }))];
};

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
