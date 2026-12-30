/**
 * The patches that take photos out of the projects that show them, for deleting (deletion.ts) and moving
 * (arrange.ts). Pure, so it is tested without Sanity.
 */
export type Row = { _key: string; refs?: Array<string> | null };

type ServiceRef = { enabled?: boolean | null; title?: string | null; photo?: string | null };

export type Referrer = {
  _id: string;
  _type: string;
  _rev: string;
  title?: string;
  cover?: string | null;
  blueToColor?: string | null;
  gallery?: Array<Row> | null;
  preview?: Array<Row> | null;
  /** Categories: their services, each with its photo (`service`: the only one they had before the list). */
  label?: string;
  service?: ServiceRef | null;
  services?: Array<ServiceRef & { _key: string }> | null;
};

/** The fields of a project, or of a category (its services), that can point to a photo. */
export const PROJECT_REFS = `_id, _type, _rev, title, label,
  "service": service{ enabled, title, "photo": photo._ref },
  "services": services[]{ _key, enabled, title, "photo": photo._ref },
  "cover": cover._ref,
  "blueToColor": blueToColor._ref,
  "gallery": gallery[]{ _key, "refs": photos[]._ref },
  "preview": preview[]{ _key, "refs": photos[]._ref }`;

/** Lina's portrait on the home page and the site's share image. No document points to it, but the build needs it. */
const PORTRAIT_ID = 'photo-lina';

/** Every photo a project shows (cover, gallery, preview, blue to color). */
export const photosOf = (p: Referrer) =>
  new Set(
    [p.cover, p.blueToColor, ...[...(p.gallery ?? []), ...(p.preview ?? [])].flatMap(r => r.refs ?? [])].filter(
      (id): id is string => Boolean(id),
    ),
  );

/**
 * The patch that takes photos out of a project: out of its gallery and
 * preview rows (a row left empty goes away), out of the blue-to-color block,
 * and, when one is the cover, the new cover in its place.
 */
export const patchWithout = (project: Referrer, photoIds: Array<string>, newCover: string | undefined) => {
  const leaving = new Set(photoIds);
  const unset: Array<string> = [];

  for (const field of ['gallery', 'preview'] as const) {
    for (const row of project[field] ?? []) {
      const refs = row.refs ?? [];
      const gone = [...new Set(refs)].filter(ref => leaving.has(ref));

      if (!gone.length) continue;

      const path = `${field}[_key=="${row._key}"]`;

      if (refs.every(ref => leaving.has(ref))) unset.push(path);
      else unset.push(...gone.map(ref => `${path}.photos[_ref=="${ref}"]`));
    }
  }

  if (project.blueToColor && leaving.has(project.blueToColor)) unset.push('blueToColor');

  let set: Record<string, unknown> | undefined;

  if (project.cover && leaving.has(project.cover)) {
    if (!newCover || leaving.has(newCover) || !photosOf(project).has(newCover)) {
      throw new Error(`Elige una nueva portada para ${project.title ?? project._id} entre sus otras fotos.`);
    }

    set = { cover: { _type: 'reference', _ref: newCover } };
  }

  return {
    patch: {
      id: project._id,
      // If someone changed the project meanwhile, nothing is saved and the user tries again.
      ifRevisionID: project._rev,
      ...(set ? { set } : {}),
      ...(unset.length ? { unset } : {}),
    },
  };
};

/**
 * Everything Sanity has to do to delete photos, as one transaction: one patch per project that uses any of them, then
 * the deletes. A service that is off just loses its photo. Throws, before anything is written, when a service on the
 * site or another document uses one of the photos, when one is the portrait of the home page, when a project would be left without photos (the site's build
 * fails on a project without cover) or when a new cover is missing.
 */
export const deletionMutations = (
  photoIds: Array<string>,
  referrers: Array<Referrer>,
  newCovers: Record<string, string>,
) => {
  const leaving = new Set(photoIds);

  if (leaving.has(PORTRAIT_ID)) {
    throw new Error(
      `${leaving.size === 1 ? 'Es' : 'Una de ellas es'} el retrato de la página de inicio y el sitio no se puede construir sin él: no se eliminó nada. Para cambiarlo, usa «Reemplazar archivo» en su detalle.`,
    );
  }

  const categories = referrers
    .filter(r => r._type === 'category')
    .map(category => ({
      category,
      services: [
        ...(category.service ? [{ ...category.service, path: 'service.photo' }] : []),
        ...(category.services ?? []).map(s => ({ ...s, path: `services[_key=="${s._key}"].photo` })),
      ].filter(s => s.photo && leaving.has(s.photo)),
    }))
    .filter(({ services }) => services.length);
  const offered = categories.flatMap(({ category, services }) =>
    services.filter(s => s.enabled).map(s => `${s.title ?? 'un servicio'} (${category.label ?? category._id})`),
  );

  if (offered.length) {
    throw new Error(
      `${leaving.size === 1 ? 'Es' : 'Una de ellas es'} la foto del servicio de ${offered.join(' y ')}: elige otra en Cotizar (Editar servicio) antes de eliminarla.`,
    );
  }

  const others = referrers.filter(
    r => r._type !== 'project' && !categories.some(c => c.category === r) && !leaving.has(r._id),
  );

  if (others.length) {
    const names = others.map(o => o._id).join(', ');

    throw new Error(
      leaving.size === 1
        ? `Otros documentos usan esta foto (${names}): no se eliminó.`
        : `Otros documentos usan alguna de estas fotos (${names}): no se eliminó ninguna.`,
    );
  }

  const projects = referrers.filter(r => r._type === 'project');
  const emptied = projects.find(p => [...photosOf(p)].every(id => leaving.has(id)));

  if (emptied) throw new Error(`${emptied.title ?? emptied._id} se quedaría sin fotos: conserva al menos una.`);

  return [
    ...projects.map(project => patchWithout(project, photoIds, newCovers[project._id])),
    ...categories.map(({ category, services }) => ({
      patch: { id: category._id, ifRevisionID: category._rev, unset: services.map(s => s.path) },
    })),
    ...photoIds.map(id => ({ delete: { id } })),
  ];
};
