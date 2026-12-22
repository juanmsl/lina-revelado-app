import { Button, Typography } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useMemo, useState, type MouseEvent } from 'react';
import { LuArrowUpDown, LuChevronRight, LuCloudUpload, LuFolderInput, LuTrash2 } from 'react-icons/lu';

import { DeletePhotosDialog } from '../components/DeletePhotosDialog';
import { GalleryOrder } from '../components/GalleryOrder';
import { GridZoomControl } from '../components/GridZoomControl';
import { Inspector } from '../components/Inspector';
import { PhotoCard } from '../components/PhotoCard';
import { MoveDialog, UploadDialog } from '../components/SelectionDialogs';
import { photosOf, type View } from '../status';

import type { DeleteResult, EditTarget, Library, Photo } from '../../../shared/api';

type Props = {
  library: Library;
  view: View;
  search: string;
  onSave: (target: EditTarget) => Promise<void>;
  onOpenDetail: (photo: Photo) => void;
  onUploadFile: (photo: Photo) => Promise<void>;
  onDelete: (photo: Photo) => void;
  onLibrary: (library: Library) => void;
};

type Filter = 'all' | 'missing' | 'uploaded' | 'changed';

const FILTERS: Array<[Filter, string]> = [
  ['all', 'Todas'],
  ['missing', 'Sin subir'],
  ['uploaded', 'En Cloudinary'],
  ['changed', 'Cambió'],
];

const passes = (photo: Photo, filter: Filter) =>
  filter === 'all' || (filter === 'changed' ? photo.changed : photo.status === filter);

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** "01 · Organizar" in the Figma file: the photos of the selected view and the inspector. */
export const LibraryPage = ({
  library,
  view,
  search,
  onSave,
  onOpenDetail,
  onUploadFile,
  onDelete,
  onLibrary,
}: Props) => {
  const [filter, setFilter] = useState<Filter>('all');
  // The checked photos (in the order they were checked) and the one the inspector shows.
  const [checkedState, setCheckedKeys] = useState<Array<string>>([]);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'move' | 'upload' | 'delete' | null>(null);
  // The project whose gallery is being reordered (it ends when the view changes).
  const [orderingId, setOrderingId] = useState<string | null>(null);

  const project = view.kind === 'project' ? (library.projects.find(p => p._id === view.id) ?? null) : null;
  const category =
    view.kind === 'category'
      ? (library.categories.find(c => c._id === view.id) ?? null)
      : project
        ? (library.categories.find(c => c._id === project.categoryId) ?? null)
        : null;

  const inView = useMemo(() => photosOf(library, view), [library, view]);
  const query = normalize(search.trim());
  // The counts follow the search, so the header and the tabs always describe what the grid can show.
  const matching = query
    ? inView.filter(p => normalize([p.title, p.file, p.region ?? '', p.description].join(' ')).includes(query))
    : inView;
  const shown = matching.filter(p => passes(p, filter));
  const count = (f: Filter) => matching.filter(p => passes(p, f)).length;
  // A deleted photo leaves the selection by itself.
  const checkedKeys = checkedState.filter(key => library.photos.some(p => p.key === key));
  const checked = checkedKeys.map(key => shown.find(p => p.key === key)).filter((p): p is Photo => Boolean(p));
  const selected = shown.find(p => p.key === focusKey) ?? null;
  const toUpload = checked.filter(p => p.status === 'missing' || p.changed);

  const clearSelection = () => {
    setCheckedKeys([]);
    setFocusKey(null);
  };

  const toggle = (key: string) => {
    if (checkedKeys.includes(key)) {
      const rest = checkedKeys.filter(k => k !== key);

      setCheckedKeys(rest);

      if (focusKey === key) setFocusKey(rest.at(-1) ?? null);
    } else {
      // The photo the inspector was showing joins the selection with the new one.
      setCheckedKeys([
        ...(selected && selected.key !== key && !checkedKeys.length ? [selected.key] : checkedKeys),
        key,
      ]);
      setFocusKey(key);
    }
  };

  const select = (key: string, event: MouseEvent) => {
    if (event.metaKey || event.shiftKey) toggle(key);
    else if (focusKey === key && checked.length <= 1) clearSelection();
    else {
      setCheckedKeys(checkedKeys.includes(key) ? checkedKeys : []);
      setFocusKey(key);
    }
  };

  /** "Eliminar" in the bar: one photo has its own dialog (App's, the same as in the inspector and 02). */
  const askDelete = () => {
    if (checked.length === 1) onDelete(checked[0]);
    else setDialog('delete');
  };

  /** The × in the dialog: with one photo left, it becomes the single-photo one. */
  const keep = (photo: Photo) => {
    const rest = checked.filter(p => p.key !== photo.key);

    toggle(photo.key);

    if (rest.length > 1) return;

    setDialog(null);

    if (rest.length) onDelete(rest[0]);
  };

  const deleted = (result: DeleteResult) => {
    setDialog(null);
    clearSelection();
    onLibrary(result.library);
  };

  const [title, voice] =
    view.kind === 'all'
      ? ['Todas las fotos', 'del portafolio']
      : view.kind === 'unassigned'
        ? ['Sin proyecto', 'fotos por ubicar']
        : view.kind === 'pending'
          ? ['Pendientes de subir', 'sin archivo en Cloudinary']
          : project
            ? [project.title, project.subtitle]
            : [category?.label ?? '', category ? `${category.title.toLowerCase()} ${category.voice}` : ''];

  return (
    <div className='flex min-h-0 flex-1'>
      <main className='flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-8 pt-6 pb-8'>
        {project && category && (
          <div className='flex items-center gap-1.5 t-label text-smoke'>
            {category.label} <LuChevronRight className='size-3' /> <span className='text-ash'>{project.title}</span>
          </div>
        )}
        <div className='flex flex-wrap items-baseline gap-x-3'>
          <Typography variant='header1' noPadding className='font-title'>
            {title}
          </Typography>
          <Typography variant='header3' noPadding className='font-serif text-[1.75rem] text-gold italic'>
            {voice}
          </Typography>
          {(project ?? category) && (
            <Button
              color='primary'
              variant='text'
              size='small'
              className='ml-auto self-center'
              aria-pressed={!selected}
              onClick={clearSelection}
            >
              {project ? 'Editar proyecto' : 'Editar categoría'}
            </Button>
          )}
        </div>
        <div className='flex gap-5 font-code t-caption'>
          <span className='text-ash'>
            {query ? `${matching.length} de ${inView.length} fotos` : `${inView.length} fotos`}
          </span>
          <span className='text-moss'>{count('uploaded')} en Cloudinary</span>
          <span className='text-ash'>{count('missing')} sin subir</span>
          {count('changed') > 0 && <span className='text-gold'>{count('changed')} cambió desde la última subida</span>}
        </div>
        <div className='flex items-center gap-1.5 border-b border-border pb-3'>
          {FILTERS.map(([value, label]) => (
            <button
              key={value}
              type='button'
              onClick={() => setFilter(value)}
              aria-pressed={filter === value}
              className={cn(
                'rounded-full border px-3 py-1.5 t-caption font-medium transition-colors',
                filter === value
                  ? 'border-border bg-raised text-foreground'
                  : 'border-transparent text-ash hover:text-foreground',
              )}
            >
              {label} · {count(value)}
            </button>
          ))}
          <div className='ml-auto flex items-center gap-1.5'>
            <GridZoomControl />
            {project && project.gallery.length > 0 && orderingId !== project._id && (
              <>
                <span className='h-4 w-px bg-border' aria-hidden />
                <button
                  type='button'
                  onClick={() => {
                    clearSelection();
                    setOrderingId(project._id);
                  }}
                  className='flex items-center gap-1.5 t-label text-ash transition-colors hover:text-foreground'
                >
                  Orden del proyecto <LuArrowUpDown className='size-3.5' />
                </button>
              </>
            )}
          </div>
        </div>
        {project && orderingId === project._id ? (
          <GalleryOrder
            key={project._id}
            project={project}
            library={library}
            onLibrary={onLibrary}
            onClose={() => setOrderingId(null)}
          />
        ) : shown.length ? (
          <div className='photo-grid'>
            {shown.map(photo => (
              <PhotoCard
                key={photo._id}
                photo={photo}
                checked={checkedKeys.includes(photo.key)}
                focused={photo.key === focusKey}
                onSelect={event => select(photo.key, event)}
                onToggle={() => toggle(photo.key)}
                onOpen={photo.status === 'uploaded' ? () => onOpenDetail(photo) : undefined}
              />
            ))}
          </div>
        ) : (
          <div className='flex flex-1 flex-col items-center justify-center gap-1 text-center'>
            <Typography variant='header4' noPadding>
              {query || filter !== 'all' ? 'Ninguna foto coincide' : 'No hay fotos aquí'}
            </Typography>
            <Typography variant='label' className='text-smoke'>
              {query || filter !== 'all'
                ? 'Cambia la búsqueda o el filtro.'
                : view.kind === 'unassigned'
                  ? 'Todas las fotos están en algún proyecto.'
                  : view.kind === 'pending'
                    ? 'Todas las fotos tienen su archivo en Cloudinary.'
                    : 'Este proyecto todavía no tiene fotos en Sanity.'}
            </Typography>
          </div>
        )}
        {checked.length > 0 && orderingId !== project?._id && (
          <div className='sticky bottom-0 mt-auto flex items-center gap-2.5 rounded-[0.625rem] border border-border bg-raised py-2.5 pr-2.5 pl-4 shadow-[0_12px_32px_rgba(0,0,0,0.5)]'>
            <span className='shrink-0 t-label font-semibold text-foreground'>
              {plural(checked.length, 'seleccionada', 'seleccionadas')}
            </span>
            <span className='min-w-0 flex-1 truncate font-code t-small text-smoke'>
              {[
                toUpload.some(p => p.status === 'missing') &&
                  plural(toUpload.filter(p => p.status === 'missing').length, 'nueva', 'nuevas'),
                toUpload.some(p => p.changed) &&
                  plural(toUpload.filter(p => p.changed).length, 'actualizada', 'actualizadas'),
              ]
                .filter(Boolean)
                .join(' · ') || (checked.length === 1 ? 'al día en Cloudinary' : 'todas al día en Cloudinary')}
            </span>
            <Button color='alert' variant='text' size='small' onClick={askDelete}>
              <LuTrash2 /> Eliminar
            </Button>
            <Button color='primary' variant='outlined' size='small' onClick={() => setDialog('move')}>
              <LuFolderInput /> Mover a…
            </Button>
            {toUpload.length > 0 && (
              <Button color='accent' size='small' onClick={() => setDialog('upload')}>
                <LuCloudUpload /> Subir {toUpload.length} a Cloudinary
              </Button>
            )}
          </div>
        )}
      </main>
      {dialog === 'move' && (
        <MoveDialog
          library={library}
          photos={checked}
          viewed={project}
          onClose={() => setDialog(null)}
          onLibrary={onLibrary}
        />
      )}
      {dialog === 'delete' && checked.length > 1 && (
        <DeletePhotosDialog
          photos={checked}
          library={library}
          onClose={() => setDialog(null)}
          onKeep={keep}
          onDeleted={deleted}
        />
      )}
      {dialog === 'upload' && <UploadDialog photos={toUpload} onClose={() => setDialog(null)} onLibrary={onLibrary} />}
      <Inspector
        library={library}
        photo={selected}
        position={selected && checked.length > 1 ? { index: checked.indexOf(selected), total: checked.length } : null}
        onCloseSelection={clearSelection}
        project={project}
        category={category}
        onSave={onSave}
        onOpenDetail={onOpenDetail}
        onUploadFile={onUploadFile}
        onDelete={onDelete}
        onLibrary={onLibrary}
      />
    </div>
  );
};
