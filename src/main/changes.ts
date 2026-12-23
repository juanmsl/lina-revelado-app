import { factChanges } from '../shared/facts';
import { serviceChanges, serviceIdentity, servicesOf, type StoredServices } from '../shared/service';
import { cameraChange, positionText } from '../shared/shot';

import { regeneratePhoto } from './cloudinary';
import { loadLibrary } from './library';
import { mutate, query } from './sanity';
import { markChanged, markUnpublished, readPlain, unmarkUnpublished } from './settings';
import { dropSnapshots, readSnapshots, setSnapshots, type Doc, type Snapshot } from './snapshots';

import type { Change, ChangeField, ChangeKind, DiscardResult, Fact, PublishReview, ShotData } from '../shared/api';

/**
 * 06 · Publicar — revisar cambios: what changed in Sanity since the last publication, field by field, and
 * "Descartar"/"Deshacer". "Before" is the local snapshot (snapshots.ts), "now" the published document.
 */

type Ref = { _ref?: string };
type Row = { photos?: Array<Ref> };

/** Fields that are not content, that publishing rewrites by itself, or that the site does not read. */
const IGNORED = new Set(['_id', '_type', '_rev', '_createdAt', '_updatedAt', 'urls', 'key', 'shotOriginal']);

const LABELS: Record<string, Record<string, string>> = {
  photo: {
    title: 'Título',
    description: 'Descripción',
    region: 'Lugar',
    altitude: 'Altitud',
    provisional: 'Foto provisional',
    watermark: 'Marca de agua',
    width: 'Tamaño',
    height: 'Tamaño',
    file: 'Archivo',
    camera: 'Datos de toma',
    latitude: 'Posición',
    longitude: 'Posición',
  },
  project: {
    title: 'Título',
    subtitle: 'Subtítulo',
    summary: 'Resumen',
    category: 'Categoría',
    cover: 'Portada',
    gallery: 'Galería',
    preview: 'Vista previa',
    blueToColor: 'Azul a color',
    order: 'Orden',
    slug: 'Dirección',
  },
  category: {
    label: 'Nombre corto',
    title: 'Título',
    voice: 'Segunda voz',
    intro: 'Introducción',
    order: 'Orden',
    slug: 'Dirección',
  },
};

/** Undo of each discard while the dialog is open: the documents it wrote, with how they were before it. */
const undoLog = new Map<string, Array<{ id: string; before: Doc | null; after: Doc | null }>>();

/** The dialog opened again or the site was published: earlier discards can no longer be undone. */
export const forgetUndo = () => undoLog.clear();

/** An object's keys may come back from Sanity in another order: sorted, so it still counts as the same value. */
const sorted = (_: string, value: unknown) =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value;

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null, sorted) === JSON.stringify(b ?? null, sorted);

const empty = (value: unknown) => value === undefined || value === null || value === '';

const shorten = (text: string, max = 90) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** Photo IDs of gallery or preview rows, in page order. */
const rowRefs = (rows: unknown) =>
  ((rows as Array<Row> | undefined) ?? []).flatMap(row => (row.photos ?? []).map(p => p._ref ?? ''));

/** A project's facts without their Sanity keys. */
const factsOf = (facts: unknown) =>
  ((facts as Array<Fact> | null | undefined) ?? []).map(({ label, value }) => ({ label, value }));

/** The services of a category, wherever they are stored. */
const categoryServices = (doc: Doc | null) => servicesOf((doc ?? {}) as StoredServices);

/**
 * Content fields of a document, without system fields; rows reduced to their photo order (row keys change), and no
 * facts the same as an empty list. A category's `service` counts as its list of `services`.
 */
const content = (doc: Doc | null) => {
  const services = doc?._type === 'category' ? categoryServices(doc) : [];

  return Object.fromEntries(
    Object.entries({ ...doc, service: undefined, services: services.length ? services : undefined })
      .filter(([name, value]) => !IGNORED.has(name) && !(name === 'facts' && !factsOf(value).length))
      .map(([name, value]) =>
        name === 'gallery' || name === 'preview'
          ? [name, { refs: rowRefs(value), sizes: ((value as Array<Row>) ?? []).map(r => r.photos?.length ?? 0) }]
          : [name, name === 'facts' ? factsOf(value) : value],
      ),
  );
};

const changedNames = (before: Doc | null, after: Doc | null) => {
  const a = content(before);
  const b = content(after);

  return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(name => !same(a[name], b[name]));
};

type Names = { photos: Map<string, Doc>; categories: Map<string, Doc> };

const photoName = (names: Names, ref?: string) => {
  const photo = ref ? names.photos.get(ref) : undefined;

  return (photo?.file as string | undefined) ?? (ref ? ref.replace(/^photo-/, '') : '—');
};

/** "3 fotos cambiaron de lugar", "+ pasillo-guadua.jpg al final", "− prueba-luz.jpg". */
const rowsSummary = (names: Names, before: unknown, after: unknown) => {
  const was = rowRefs(before);
  const now = rowRefs(after);
  const added = now.filter(id => !was.includes(id));
  const removed = was.filter(id => !now.includes(id));
  const keptWas = was.filter(id => now.includes(id));
  const keptNow = now.filter(id => was.includes(id));
  const moved = keptNow.filter((id, i) => keptWas[i] !== id).length;
  const parts: Array<string> = [];

  if (added.length === 1 && now.at(-1) === added[0]) parts.push(`+ ${photoName(names, added[0])} al final`);
  else if (added.length) parts.push(`+ ${added.map(id => photoName(names, id)).join(', ')}`);

  if (removed.length) parts.push(`− ${removed.map(id => photoName(names, id)).join(', ')}`);

  if (moved) parts.push(moved === 1 ? '1 foto cambió de lugar' : `${moved} fotos cambiaron de lugar`);

  return parts.join(' · ') || 'Filas reorganizadas';
};

/** A value as the dialog shows it. */
const show = (type: string, name: string, value: unknown, doc: Doc | null, names: Names): string => {
  if (empty(value)) return '—';

  if (name === 'watermark') return value === false ? 'Sin marca' : 'Con marca';

  if (typeof value === 'boolean') return value ? 'Sí' : 'No';

  if (name === 'slug')
    return `/${type === 'project' ? 'proyectos' : 'categorias'}/${(value as { current?: string }).current ?? ''}`;

  if (name === 'category') return (names.categories.get((value as Ref)._ref ?? '')?.label as string) ?? '—';

  if (name === 'cover' || name === 'blueToColor') return photoName(names, (value as Ref)._ref);

  if (name === 'width' || name === 'height') return `${doc?.width ?? '?'} × ${doc?.height ?? '?'}`;

  if (name === 'latitude' || name === 'longitude') return positionText((doc ?? {}) as ShotData) ?? '—';

  if (typeof value === 'object') return 'con datos';

  return shorten(String(value));
};

const fieldsOf = (type: string, before: Doc, after: Doc, names: Names): Array<ChangeField> => {
  const fields: Array<ChangeField> = [];
  const seen = new Set<string>();

  for (const name of changedNames(before, after)) {
    const label = LABELS[type]?.[name] ?? name;

    if (seen.has(label)) continue;

    seen.add(label);

    if (name === 'gallery' || name === 'preview') {
      fields.push({ label, before: null, after: rowsSummary(names, before[name], after[name]) });

      continue;
    }

    if (name === 'facts') {
      fields.push(...factChanges(factsOf(before.facts), factsOf(after.facts)));

      continue;
    }

    if (name === 'services') {
      const lines = serviceChanges(categoryServices(before), categoryServices(after), id => photoName(names, id));

      fields.push(...lines.map(l => ({ ...l, before: l.before && shorten(l.before), after: shorten(l.after) })));

      continue;
    }

    if (name === 'camera') {
      const camera = cameraChange((before as ShotData).camera, (after as ShotData).camera);

      fields.push({ label, before: camera.before ?? '—', after: camera.after ?? '—' });

      continue;
    }

    fields.push({
      label,
      before: show(type, name, before[name], before, names),
      after: show(type, name, after[name], after, names),
    });
  }

  return fields;
};

const typeOf = (id: string, doc: Doc | null): Change['type'] | null => {
  const type = doc?._type ?? id.split('-')[0];

  return type === 'photo' || type === 'project' || type === 'category' ? type : null;
};

const titleOf = (type: Change['type'], doc: Doc | null, id: string) =>
  String((type === 'category' ? doc?.label : doc?.title) ?? id.replace(/^(photo|project|category)-/, ''));

const detailOf = (type: Change['type'], doc: Doc | null) => {
  if (type === 'photo') return String(doc?.file ?? '');

  const slug = (doc?.slug as { current?: string } | undefined)?.current ?? '';

  return type === 'project' ? `/proyectos/${slug}` : `/categorias/${slug}`;
};

type Entry = { change: Change; before: Doc | null; after: Doc | null };

/** Builds every change, and drops the documents that ended up as they were (nothing left to publish). */
const build = async (): Promise<{ entries: Array<Entry> }> => {
  const [{ unpublished, changed }, snapshots] = await Promise.all([readPlain(), readSnapshots()]);
  const current = await query<Array<Doc>>('*[_id in $ids]', { ids: unpublished });
  const byId = new Map(current.map(doc => [doc._id, doc]));
  const lookups = await query<{ photos: Array<Doc>; categories: Array<Doc> }>(
    '{ "photos": *[_type == "photo"]{ _id, _type, file }, "categories": *[_type == "category"]{ _id, _type, label } }',
  );
  const names: Names = {
    photos: new Map(lookups.photos.map(p => [p._id, p])),
    categories: new Map(lookups.categories.map(c => [c._id, c])),
  };

  // Deleted photos keep their file name from the snapshot.
  for (const { doc } of Object.values(snapshots)) {
    if (doc?._type === 'photo' && !names.photos.has(doc._id)) names.photos.set(doc._id, doc);
  }

  const live = new Set(lookups.photos.map(p => p._id));
  const created = new Set(unpublished.filter(id => snapshots[id] && !snapshots[id].doc && byId.has(id)));
  const settled: Array<string> = [];
  const entries: Array<Entry> = [];

  for (const id of unpublished) {
    const snapshot: Snapshot | undefined = snapshots[id];
    const after = byId.get(id) ?? null;
    const before = snapshot?.doc ?? null;
    const type = typeOf(id, after ?? before);

    if (!type) continue;

    if (snapshot && !before && !after) {
      settled.push(id);

      continue;
    }

    if (snapshot && before && after && changedNames(before, after).length === 0) {
      settled.push(id);

      continue;
    }

    const doc = after ?? before;
    const base = {
      id,
      type,
      title: titleOf(type, doc, id),
      detail: detailOf(type, doc),
      photoId: type === 'photo' ? (after ? id : null) : ((doc?.cover as Ref | undefined)?._ref ?? null),
    };

    let change: Change;

    if (!snapshot) {
      change = {
        ...base,
        kind: after ? 'edited' : 'deleted',
        fields: [],
        discard: 'no',
        note: 'Cambió desde la última publicación, pero Revelado no guardó cómo estaba: no se puede descartar.',
      };
    } else if (!before) {
      const fields: Array<ChangeField> = [];

      if (type === 'photo') {
        // The projects that received it changed too, so they are among the pending documents.
        const homes = current.filter(p => p._type === 'project' && rowRefs(p.gallery).includes(id));
        const place = homes
          .map(p => `${p.title}${rowRefs(p.gallery).at(-1) === id ? ', al final de la galería' : ''}`)
          .join(' · ');

        if (place) fields.push({ label: 'Proyecto', before: null, after: place });
      }

      const usedBy =
        type === 'category'
          ? current.filter(p => p._type === 'project' && (p.category as Ref | undefined)?._ref === id)
          : [];

      change = {
        ...base,
        kind: 'new',
        fields,
        discard: type === 'photo' ? 'delete' : usedBy.length ? 'no' : 'yes',
        ...(usedBy.length && {
          note: `La usa ${usedBy.map(p => p.title).join(', ')}: descarta primero ${usedBy.length === 1 ? 'ese proyecto' : 'esos proyectos'}.`,
        }),
      };
    } else if (!after) {
      change = {
        ...base,
        kind: 'deleted',
        fields: [],
        discard: 'no',
        note:
          type === 'photo'
            ? 'No se puede descartar: el archivo ya se borró de Cloudinary. Sale del sitio al publicar.'
            : 'No se puede descartar: se eliminó. Sale del sitio al publicar.',
      };
    } else {
      const fields = fieldsOf(type, before, after, names);
      const fieldNames = changedNames(before, after);
      let kind: ChangeKind = 'edited';
      let discard: Change['discard'] = 'yes';
      let note: string | undefined;

      if (type === 'photo') {
        if (fieldNames.includes('watermark')) {
          kind = 'watermark';

          // Versions never regenerated after the change still match "before": going back costs nothing.
          if (!changed.includes(id)) {
            discard = 'regenerate';
            note = `Descartar vuelve a «${show(type, 'watermark', before.watermark, before, names)}» y regenera sus versiones (gasta créditos).`;
          }
        }

        if (fieldNames.includes('width') || fieldNames.includes('height')) {
          discard = 'no';
          note = 'El archivo se reemplazó en Cloudinary: no se puede volver al anterior.';
        }
      }

      if (type === 'category') {
        if (categoryServices(before).some(({ photoId }) => photoId && !live.has(photoId))) {
          discard = 'no';
          note = 'Una foto que tenían sus servicios se eliminó: no se puede volver a como estaba.';
        }
      }

      if (type === 'project') {
        const rows = ['gallery', 'preview', 'cover', 'blueToColor'];
        const onlyRows = fieldNames.every(n => rows.includes(n));
        const addedNew = [...rowRefs(after.gallery), ...rowRefs(after.preview)].some(
          ref => created.has(ref) && !rowRefs(before.gallery).includes(ref),
        );
        // Writing "before" back would point at a photo that no longer exists.
        const lostPhoto = [
          ...rowRefs(before.gallery),
          ...rowRefs(before.preview),
          (before.cover as Ref | undefined)?._ref,
          (before.blueToColor as Ref | undefined)?._ref,
        ].some(ref => ref && !live.has(ref));
        const moved = rowsSummary(names, before.gallery, after.gallery).includes('lugar');

        if (onlyRows) kind = !addedNew && (fieldNames.includes('cover') || moved) ? 'order' : 'gallery';

        if (addedNew) {
          discard = 'with-photo';
        } else if (lostPhoto) {
          discard = 'no';
          note = 'Una de sus fotos se eliminó: no se puede volver a como estaba.';
        }
      }

      change = { ...base, kind, fields, discard, ...(note && { note }) };
    }

    entries.push({ change, before, after });
  }

  if (settled.length) {
    await unmarkUnpublished(settled);
    await dropSnapshots(settled);
  }

  return { entries };
};

export const getChanges = async (fresh = false): Promise<PublishReview> => {
  if (fresh) forgetUndo();

  const [{ entries }, { lastPublishedAt, lastPublishDeployed }] = await Promise.all([build(), readPlain()]);

  return {
    changes: entries.map(e => ({ ...e.change, undo: false })),
    discarded: [...undoLog.keys()],
    lastPublishedAt,
    lastPublishDeployed,
  };
};

const strip = (doc: Doc) =>
  Object.fromEntries(Object.entries(doc).filter(([name]) => !['_rev', '_createdAt', '_updatedAt'].includes(name)));

const write = (id: string, doc: Doc | null) => (doc ? { createOrReplace: strip(doc) } : { delete: { id } });

/** The services a category gained and lost since the last publication. */
const serviceMoves = ({ change, before, after }: Entry) => {
  const ids = (doc: Doc | null) => categoryServices(doc).map(service => serviceIdentity(change.id, service.key));
  const was = ids(before);
  const now = ids(after);

  return { gained: now.filter(id => !was.includes(id)), lost: was.filter(id => !now.includes(id)) };
};

/**
 * The other categories a category exchanged services with: they are discarded together, or a service would end up in
 * both or in none.
 */
const movedWith = (entry: Entry, entries: Array<Entry>) => {
  const group = [entry];

  for (const one of group) {
    const { gained, lost } = serviceMoves(one);

    group.push(
      ...entries.filter(other => {
        if (other.change.type !== 'category' || group.includes(other)) return false;

        const moves = serviceMoves(other);

        return moves.gained.some(id => lost.includes(id)) || moves.lost.some(id => gained.includes(id));
      }),
    );
  }

  const others = group.slice(1);
  const blocked = others.find(other => other.change.discard !== 'yes' || !other.before);

  if (blocked) {
    throw new Error(
      `Un servicio se movió entre esta categoría y ${blocked.change.title}, que no se puede descartar a la vez. Devuélvelo desde Cotizar.`,
    );
  }

  return others;
};

/**
 * "Descartar": writes the document back as it was at the last publication (or deletes it when it is new). A new
 * project also gives back the photos it took from other projects, and a category, the services it exchanged with others. A watermark change regenerates the versions
 * (the dialog asks first: it spends credits). Photos are never deleted here: a new photo goes through 05.
 */
export const discardChange = async (id: string): Promise<DiscardResult> => {
  const { entries } = await build();
  const entry = entries.find(e => e.change.id === id);

  if (!entry) throw new Error('Ese cambio ya no está pendiente.');

  const { change } = entry;

  if (change.discard !== 'yes' && change.discard !== 'regenerate')
    throw new Error('Este cambio no se puede descartar.');

  const targets = [entry];

  // A new project gives back the photos it took: projects that had them before and lost them.
  if (change.type === 'project' && change.kind === 'new') {
    const taken = [...rowRefs(entry.after?.gallery), ...rowRefs(entry.after?.preview)];

    targets.push(
      ...entries.filter(
        e =>
          e !== entry &&
          e.change.type === 'project' &&
          e.change.discard === 'yes' &&
          e.before &&
          e.after &&
          taken.some(ref => rowRefs(e.before?.gallery).includes(ref) && !rowRefs(e.after?.gallery).includes(ref)),
      ),
    );
  }

  if (change.type === 'category') targets.push(...movedWith(entry, entries));

  await mutate(
    targets.map(t => write(t.change.id, t.before)),
    { untracked: true },
  );

  undoLog.set(
    id,
    targets.map(t => ({ id: t.change.id, before: t.before, after: t.after })),
  );

  const ids = targets.map(t => t.change.id);

  await unmarkUnpublished(ids);
  await dropSnapshots(ids);

  if (change.type === 'photo' && change.kind === 'watermark') {
    if (change.discard === 'regenerate' && entry.before) {
      await regeneratePhoto(String(entry.before.file), entry.before.watermark !== false);
    }

    await markChanged([id], false);
  }

  return { library: await loadLibrary(), review: await getChanges() };
};

/** "Deshacer": puts back what a discard undid, while the dialog is open. */
export const undoDiscard = async (id: string): Promise<DiscardResult> => {
  const log = undoLog.get(id);

  if (!log) throw new Error('Ya no se puede deshacer: cierra y vuelve a abrir Publicar.');

  await mutate(
    log.map(e => write(e.id, e.after)),
    { untracked: true },
  );
  await setSnapshots(Object.fromEntries(log.map(e => [e.id, { doc: e.before, at: new Date().toISOString() }])));
  await markUnpublished(log.map(e => e.id));

  // A watermark change put back leaves the versions as "before" again: the photo is "Cambió" until regenerated.
  for (const e of log) {
    if (e.before?._type === 'photo' && !same(e.before.watermark, e.after?.watermark)) {
      await markChanged([e.id], true);
    }
  }

  undoLog.delete(id);

  return { library: await loadLibrary(), review: await getChanges() };
};
