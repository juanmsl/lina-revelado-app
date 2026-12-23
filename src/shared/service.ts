import type { CategoryService, ChangeField } from './api';

/**
 * The services of a category (Sanity `services`), managed from the Cotizador, which uses all of them. The ones on
 * (`enabled`, "Mostrar en el portafolio") are also listed on linanieto.com (/servicios and /cotizar), in the order of
 * the categories and of this list.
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

/**
 * What identifies a service in every category, so it is still the same one after moving to another: its key, or for
 * the key all the first ones share, one with its category. A moved service takes this as its key.
 */
export const serviceIdentity = (categoryId: string, key: string) =>
  key === FIRST_KEY ? `${categoryId.replace(/^category-/, '')}-${FIRST_KEY}` : key;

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

/** Why these services cannot be saved, or null. `taken`: the titles of the services that are not in the list. */
export const servicesError = (services: Array<CategoryService>, taken: Array<string> = []): string | null => {
  const used = new Set(taken.map(titleKey));

  for (const { enabled, title, description, photoId } of services) {
    const name = `«${title.trim()}»`;

    if (!title.trim()) return 'Escribe el título del servicio.';

    if (title.trim().length > TITLE_MAX) return `${name}: el título puede tener hasta ${TITLE_MAX} letras.`;

    if (used.has(titleKey(title))) return `${name}: ya hay otro servicio con ese título.`;

    used.add(titleKey(title));

    const missing = [!description.trim() && 'una descripción', !photoId && 'una foto'].filter(Boolean);

    if (enabled && missing.length) return `${name}: para mostrarlo en el portafolio falta ${missing.join(' y ')}.`;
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
    ['En el portafolio', enabled ? 'Sí' : 'No'],
    ['Título', title || '—'],
    ['Descripción', description || '—'],
    ['Foto', photoId ? photoName(photoId) : '—'],
  ];
  const label = ({ title }: CategoryService) => `Servicio ${title || 'sin título'}`;
  const was = new Map(before.map(service => [service.key, service]));
  const now = new Set(after.map(service => service.key));

  const lines = after.flatMap((service): Array<ChangeField> => {
    const old = was.get(service.key);

    if (!old)
      return [
        {
          label: label(service),
          before: null,
          after: service.enabled ? 'Nuevo' : 'Nuevo, sin mostrar en el portafolio',
        },
      ];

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
