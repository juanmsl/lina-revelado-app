import { Button, Select, Typography } from 'polpo/components';
import { useState } from 'react';
import { LuCloudUpload, LuFolderInput } from 'react-icons/lu';

import { api } from '../api';
import { projectsWith } from '../status';

import { Dialog } from './Dialog';

import type { Library, Photo, Project } from '../../../shared/api';

/** Versions Cloudinary makes for a photo: the watermarked ladder (6) or only lina_page. */
const versionsOf = (photo: Photo) => (photo.watermark ? 6 : 1);

/** The project a photo leaves when it moves: the one in view, or its only project (none when ambiguous). */
const sourceOf = (library: Library, photo: Photo, viewed: Project | null) => {
  const usedIn = projectsWith(library, photo.key);

  if (viewed && usedIn.some(p => p._id === viewed._id)) return { from: viewed, ambiguous: false };

  return { from: usedIn.length === 1 ? usedIn[0] : null, ambiguous: usedIn.length > 1 };
};

type MoveProps = {
  library: Library;
  photos: Array<Photo>;
  viewed: Project | null;
  onClose: () => void;
  onLibrary: (library: Library) => void;
};

/** "Mover a…" in the selection bar (Figma 01): every selected photo goes to the end of another project's gallery. */
export const MoveDialog = ({ library, photos, viewed, onClose, onLibrary }: MoveProps) => {
  const [category, setCategory] = useState<string | null>(
    library.categories.find(c => c._id === viewed?.categoryId)?.label ?? null,
  );
  const [projectTitle, setProjectTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryOf = library.categories.find(c => c.label === category);
  const to = library.projects.find(p => p.categoryId === categoryOf?._id && p.title === projectTitle) ?? null;
  const plan = photos.map(photo => ({ photo, ...sourceOf(library, photo, viewed) }));
  // A cover cannot leave its project (it would have none), and a photo in several projects needs one in view.
  const stays = plan.filter(
    ({ photo, from, ambiguous }) => ambiguous || from?.coverKey === photo.key || from?._id === to?._id,
  );
  const moves = plan.filter(entry => !stays.includes(entry));

  const move = async () => {
    if (!to) return;

    setBusy(true);
    setError(null);

    try {
      let next = library;

      for (const { photo, from } of moves) next = await api.movePhoto(photo._id, from?._id ?? null, to._id);

      onLibrary(next);
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
      onLibrary(await api.loadLibrary());
    }
  };

  return (
    <Dialog
      id='move-photos'
      title={`Mover ${photos.length === 1 ? '1 foto' : `${photos.length} fotos`}`}
      isOpen
      onClose={() => !busy && onClose()}
      error={error}
      actions={
        <>
          <Button color='primary' variant='text' size='small' onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button
            color='primary'
            size='small'
            onClick={() => void move()}
            disabled={!to || !moves.length}
            isLoading={busy}
          >
            <LuFolderInput /> {to ? `Mover a ${to.title}` : 'Mover'}
          </Button>
        </>
      }
    >
      <div className='grid grid-cols-2 gap-3'>
        <Select
          name='move-category'
          label='Categoría'
          placeholder='Elige'
          options={library.categories.map(c => c.label)}
          value={category}
          setValue={value => {
            setCategory(value as string | null);
            setProjectTitle(null);
          }}
        />
        <Select
          name='move-project'
          label='Proyecto'
          placeholder='Elige'
          options={library.projects.filter(p => p.categoryId === categoryOf?._id).map(p => p.title)}
          value={projectTitle}
          setValue={value => setProjectTitle(value as string | null)}
        />
      </div>
      {to && (
        <Typography variant='small' noPadding className='text-smoke'>
          {moves.length
            ? `${moves.length === 1 ? 'Va' : `Van ${moves.length}`} al final de la galería de ${to.title}, en una sola operación por foto.`
            : 'Ninguna de las fotos seleccionadas puede moverse ahí.'}
        </Typography>
      )}
      {to && stays.length > 0 && (
        <div className='flex flex-col gap-1 rounded-lg border border-gold bg-background p-3.5'>
          <span className='t-label text-gold'>Se quedan donde están:</span>
          {stays.map(({ photo, from, ambiguous }) => (
            <span key={photo._id} className='font-code t-small text-ash'>
              {photo.file} ·{' '}
              {ambiguous
                ? 'está en varios proyectos: muévela desde uno de ellos'
                : from?._id === to._id
                  ? `ya está en ${to.title}`
                  : `es la portada de ${from?.title}`}
            </span>
          ))}
        </div>
      )}
    </Dialog>
  );
};

type UploadProps = {
  photos: Array<Photo>;
  onClose: () => void;
  onLibrary: (library: Library) => void;
};

/**
 * "Subir N a Cloudinary" in the selection bar (Figma 01). Photos without a file
 * ask for theirs one by one; photos marked "Cambió" get their versions made
 * again. Both spend Cloudinary credits, so it asks first.
 */
export const UploadDialog = ({ photos, onClose, onLibrary }: UploadProps) => {
  const fresh = photos.filter(p => p.status === 'missing');
  const changed = photos.filter(p => p.changed);
  const versions = [...fresh, ...changed].reduce((sum, p) => sum + versionsOf(p), 0);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setError(null);

    const failed: Array<string> = [];

    for (const [i, photo] of fresh.entries()) {
      setStep(`Archivo ${i + 1} de ${fresh.length}: ${photo.file}`);

      try {
        await api.uploadFileFor(photo._id);
      } catch (e) {
        failed.push(`${photo.file}: ${(e as Error).message}`);
      }
    }

    for (const [i, photo] of changed.entries()) {
      setStep(`Regenerando ${i + 1} de ${changed.length}: ${photo.file}`);

      try {
        await api.regenerate(photo._id);
      } catch (e) {
        failed.push(`${photo.file}: ${(e as Error).message}`);
      }
    }

    try {
      onLibrary(await api.loadLibrary());
    } catch (e) {
      failed.push(`No se pudo recargar la biblioteca: ${(e as Error).message}`);
    }

    setStep(null);

    if (failed.length) setError(failed.join(' · '));
    else onClose();
  };

  return (
    <Dialog
      id='upload-photos'
      title={`Subir ${fresh.length + changed.length} a Cloudinary`}
      isOpen
      onClose={() => !step && onClose()}
      error={error}
      actions={
        <>
          <Button color='primary' variant='text' size='small' onClick={onClose} disabled={Boolean(step)}>
            {error ? 'Cerrar' : 'Cancelar'}
          </Button>
          <Button color='accent' size='small' onClick={() => void run()} isLoading={Boolean(step)}>
            <LuCloudUpload /> Subir y generar {versions} versiones
          </Button>
        </>
      }
    >
      <div className='flex flex-col gap-2.5 rounded-lg border border-border bg-background p-3.5'>
        {fresh.length > 0 && (
          <span className='t-label text-ash'>
            {fresh.length === 1 ? '1 nueva' : `${fresh.length} nuevas`}: eliges el archivo de cada una (
            {fresh.map(p => p.file).join(', ')}).
          </span>
        )}
        {changed.length > 0 && (
          <span className='t-label text-ash'>
            {changed.length === 1 ? '1 actualizada' : `${changed.length} actualizadas`}: se vuelven a generar sus
            versiones con la marca de agua elegida ({changed.map(p => p.file).join(', ')}).
          </span>
        )}
      </div>
      <Typography variant='small' noPadding className='text-smoke'>
        {step ?? 'Gasta créditos de Cloudinary. El sitio cambia en la próxima publicación.'}
      </Typography>
    </Dialog>
  );
};
