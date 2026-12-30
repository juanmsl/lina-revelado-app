import { Button, Input, Select, Textarea, Typography } from 'polpo/components';
import { useState } from 'react';
import { LuPlus } from 'react-icons/lu';

import { Dialog } from './Dialog';

import type { Library, NewProject, Photo } from '../../../shared/api';

type Props = {
  library: Library;
  categoryId: string | null;
  /**
   * Photos it can start with (the first one chosen is the cover). `null` when the photos are not in Sanity
   * yet (Sin organizar): the first one uploaded becomes the cover.
   */
  photos: Array<Photo> | null;
  onClose: () => void;
  onSubmit: (project: NewProject, photoIds: Array<string>) => Promise<void>;
};

/**
 * "+ Nuevo proyecto" (Figma 01 and 03). The site's build fails on a project
 * without cover, so a project is only created with a photo for it.
 */
export const NewProjectDialog = ({ library, categoryId, photos, onClose, onSubmit }: Props) => {
  const [category, setCategory] = useState(library.categories.find(c => c._id === categoryId)?.label ?? null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [kind, setKind] = useState('');
  const [summary, setSummary] = useState('');
  const pool = photos?.length ? photos : library.photos;
  const label = (p: Photo) => (pool.filter(o => o.title === p.title).length > 1 ? `${p.title} · ${p.file}` : p.title);
  const [cover, setCover] = useState<string | null>(photos?.[0] ? label(photos[0]) : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoryOf = library.categories.find(c => c.label === category);
  const coverPhoto = pool.find(p => label(p) === cover);
  const ready = Boolean(
    categoryOf && title.trim() && subtitle.trim() && summary.trim() && (photos === null || coverPhoto),
  );

  const submit = async () => {
    if (!categoryOf) return;

    setBusy(true);
    setError(null);

    // The cover first, then the rest of the chosen photos in their order.
    const ids = coverPhoto
      ? [coverPhoto._id, ...(photos ?? []).map(p => p._id).filter(id => id !== coverPhoto._id)]
      : [];

    try {
      await onSubmit(
        {
          categoryId: categoryOf._id,
          title,
          subtitle,
          summary,
          facts: kind.trim() ? [{ label: 'Tipo', value: kind.trim() }] : [],
        },
        ids,
      );
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      id='new-project'
      title='Nuevo proyecto'
      voice={categoryOf ? `en ${categoryOf.label}` : undefined}
      isOpen
      onClose={() => !busy && onClose()}
      error={error}
      actions={
        <>
          <Button color='primary' variant='text' size='small' onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button color='primary' size='small' onClick={() => void submit()} disabled={!ready} isLoading={busy}>
            <LuPlus /> {photos === null ? 'Usar este proyecto' : 'Crear proyecto'}
          </Button>
        </>
      }
    >
      <div className='flex flex-col gap-3'>
        <Select
          name='new-project-category'
          label='Categoría'
          placeholder='Elige'
          options={library.categories.map(c => c.label)}
          value={category}
          setValue={value => setCategory(value as string | null)}
        />
        <div className='grid grid-cols-2 gap-3'>
          <Input name='new-project-title' label='Título' value={title} setValue={setTitle} placeholder='Amazonas' />
          <Input
            name='new-project-subtitle'
            label='Subtítulo'
            value={subtitle}
            setValue={setSubtitle}
            placeholder='río y selva'
          />
        </div>
        <Input
          name='new-project-kind'
          label='Tipo (opcional)'
          value={kind}
          setValue={setKind}
          placeholder='Paisaje y naturaleza'
        />
        <Textarea name='new-project-summary' label='Resumen' rows={3} value={summary} setValue={setSummary} />
        {photos === null ? (
          <Typography variant='small' noPadding className='text-smoke'>
            Se crea en Sanity al subir las fotos: la primera que suba es su portada.
          </Typography>
        ) : (
          <>
            <Select
              name='new-project-cover'
              label='Portada'
              placeholder='Elige una foto'
              options={pool.map(label)}
              value={cover}
              setValue={value => setCover(value as string | null)}
            />
            <Typography variant='small' noPadding className='text-smoke'>
              {photos.length > 1
                ? `Empieza con las ${photos.length} fotos seleccionadas en su galería.`
                : 'Empieza con la portada en su galería. Se guarda en Sanity y aparece en el sitio en la próxima publicación.'}
            </Typography>
          </>
        )}
      </div>
    </Dialog>
  );
};
