import type { CategoryService, ChangeField } from './api';

/**
 * A category offered as a service on linanieto.com/servicios (Sanity `service`): its title, description and photo
 * there. The site lists the enabled ones in the order of the categories; one that is off keeps its texts and photo.
 */
type StoredService = {
  enabled?: boolean;
  title?: string;
  description?: string;
  photo?: { _type: 'reference'; _ref: string };
};

export const NO_SERVICE: CategoryService = { enabled: false, title: '', description: '', photoId: null };

/** Why this service cannot be saved, or null. One that is off can be incomplete. */
export const serviceError = ({ enabled, title, description, photoId }: CategoryService): string | null => {
  if (!enabled) return null;

  const missing = [
    !title.trim() && 'un título',
    !description.trim() && 'una descripción',
    !photoId && 'una foto',
  ].filter((part): part is string => Boolean(part));

  return missing.length
    ? `Para ofrecerla como servicio falta ${missing.join(', ').replace(/, ([^,]*)$/, ' y $1')}.`
    : null;
};

/** The service as Sanity stores it, or null when there is nothing to keep. Throws when it is not complete. */
export const serviceDocument = (service: CategoryService): StoredService | null => {
  const error = serviceError(service);

  if (error) throw new Error(error);

  const title = service.title.trim();
  const description = service.description.trim();
  const { enabled, photoId } = service;

  if (!enabled && !title && !description && !photoId) return null;

  return {
    enabled,
    ...(title && { title }),
    ...(description && { description }),
    ...(photoId && { photo: { _type: 'reference', _ref: photoId } }),
  };
};

/** 06 · Publicar: one line per part of the service that changed. */
export const serviceChanges = (before: unknown, after: unknown, photoName: (id: string) => string) => {
  const parts = (service: unknown): Array<[string, string]> => {
    const { enabled, title, description, photo } = (service ?? {}) as StoredService;

    return [
      ['Servicio', enabled ? 'Sí' : 'No'],
      ['Servicio · Título', title ?? '—'],
      ['Servicio · Descripción', description ?? '—'],
      ['Servicio · Foto', photo ? photoName(photo._ref) : '—'],
    ];
  };
  const now = parts(after);

  return parts(before)
    .map(([label, value], i): ChangeField => ({ label, before: value, after: now[i][1] }))
    .filter(field => field.before !== field.after);
};
