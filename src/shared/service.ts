import type { CategoryService, ChangeField } from './api';

/**
 * The services of a category (Sanity `services`): the ones on are listed on linanieto.com (/servicios and /cotizar)
 * and in the Cotizador, in the order of the categories and of this list. One that is off keeps its data.
 */
type StoredService = {
  _key: string;
  _type: 'service';
  enabled: boolean;
  title?: string;
  description?: string;
  photo?: { _type: 'reference'; _ref: string };
};

/** What a category document can have: a category had only one, in `service`, until 2026-12-22. */
export type StoredServices = {
  service?: Partial<StoredService> | null;
  services?: Array<Partial<StoredService>> | null;
};

/** The key of the service that was in `service`: it keeps it in the list, so it is still the same one. */
export const FIRST_KEY = 'main';

/** The email of /cotizar and Tarifas cut longer names. */
const TITLE_MAX = 60;

export const servicesOf = ({ service, services }: StoredServices): Array<CategoryService> =>
  (services ?? (service ? [{ ...service, _key: FIRST_KEY }] : [])).map(s => ({
    key: s._key ?? FIRST_KEY,
    enabled: s.enabled === true,
    title: s.title ?? '',
    description: s.description ?? '',
    photoId: s.photo?._ref ?? null,
  }));

/** Two titles that read the same. */
const titleKey = (title: string) => title.trim().toLocaleLowerCase('es');

/** Why these services cannot be saved, or null. `taken`: the titles of the other categories' services that are on. */
export const servicesError = (services: Array<CategoryService>, taken: Array<string> = []): string | null => {
  const used = new Set(taken.map(titleKey));

  for (const [i, { enabled, title, description, photoId }] of services.entries()) {
    const name = title.trim() ? `«${title.trim()}»` : `El servicio ${i + 1}`;

    if (title.trim().length > TITLE_MAX) return `${name}: el título puede tener hasta ${TITLE_MAX} letras.`;

    if (!title.trim()) return `${name} necesita un título.`;

    if (!enabled) continue;

    const missing = [!description.trim() && 'una descripción', !photoId && 'una foto'].filter(Boolean);

    if (missing.length) return `${name}: para activarlo falta ${missing.join(' y ')}.`;

    if (used.has(titleKey(title))) return `${name}: ya hay otro servicio activo con ese título.`;

    used.add(titleKey(title));
  }

  return null;
};

/** The services as Sanity stores them. Throws when they cannot be saved. */
export const serviceDocuments = (services: Array<CategoryService>, taken?: Array<string>): Array<StoredService> => {
  const error = servicesError(services, taken);

  if (error) throw new Error(error);

  return services.map(({ key, enabled, title, description, photoId }) => ({
    _key: key,
    _type: 'service',
    enabled,
    title: title.trim(),
    ...(description.trim() && { description: description.trim() }),
    ...(photoId && { photo: { _type: 'reference', _ref: photoId } }),
  }));
};

/** 06 · Publicar: a line per service added or deleted, per part of one that changed, and for a new order. */
export const serviceChanges = (
  before: Array<CategoryService>,
  after: Array<CategoryService>,
  photoName: (id: string) => string,
): Array<ChangeField> => {
  const parts = ({ enabled, title, description, photoId }: CategoryService): Array<[string, string]> => [
    ['Activo', enabled ? 'Sí' : 'No'],
    ['Título', title || '—'],
    ['Descripción', description || '—'],
    ['Foto', photoId ? photoName(photoId) : '—'],
  ];
  const label = ({ title }: CategoryService) => `Servicio ${title || 'sin título'}`;
  const was = new Map(before.map(service => [service.key, service]));
  const now = new Set(after.map(service => service.key));

  const lines = after.flatMap((service): Array<ChangeField> => {
    const old = was.get(service.key);

    if (!old) return [{ label: label(service), before: null, after: service.enabled ? 'Nuevo' : 'Nuevo, inactivo' }];

    const next = parts(service);

    return parts(old)
      .map(([name, value], i) => ({ label: `${label(old)} · ${name}`, before: value, after: next[i][1] }))
      .filter(field => field.before !== field.after);
  });
  const order = (list: Array<CategoryService>, other: { has: (key: string) => boolean }) =>
    list
      .map(service => service.key)
      .filter(key => other.has(key))
      .join();

  return [
    ...lines,
    ...before.filter(s => !now.has(s.key)).map(s => ({ label: label(s), before: null, after: 'Eliminado' })),
    ...(order(before, now) === order(after, was) ? [] : [{ label: 'Servicios', before: null, after: 'Otro orden' }]),
  ];
};
