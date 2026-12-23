import { Button, Input, Select, Switch, Textarea } from 'polpo/components';
import { useState } from 'react';
import { LuCheck, LuPlus } from 'react-icons/lu';

import { servicesError } from '../../../shared/service';
import { Dialog } from '../components/Dialog';

import { ServicePhoto } from './wizard/parts';

import type { Category, CategoryService, EditTarget, Library, Photo } from '../../../shared/api';

/** A service in Sanity: the category it is in and its data there. */
export type SanityService = { category: Category; service: CategoryService };

type Save = (target: EditTarget) => Promise<void>;

const saveServices = (onSave: Save, category: Category, services: Array<CategoryService>) =>
  onSave({ type: 'category', id: category._id, patch: { services } });

/** The photos to choose from: the ones of the service's category first, then the rest. */
const photosFor = (library: Library, category: Category | null) => {
  const own = new Set(library.projects.filter(p => p.categoryId === category?._id).flatMap(p => p.photoKeys));

  return [...library.photos.filter(p => own.has(p.key)), ...library.photos.filter(p => !own.has(p.key))];
};

type ServiceDialogProps = {
  library: Library;
  /** The service to edit, or null for a new one. */
  editing: SanityService | null;
  /** The title a new one starts with: a service with quotes that is no longer in Sanity. */
  name?: string;
  onSave: Save;
  onClose: () => void;
};

/**
 * "+" next to POR SERVICIO and "Editar servicio": what a service is in Sanity. The Cotizador uses all of them;
 * "Mostrar en el portafolio" also lists it on linanieto.com. What it charges is in Tarifas.
 */
export const ServiceDialog = ({ library, editing, name = '', onSave, onClose }: ServiceDialogProps) => {
  const [category, setCategory] = useState<Category | null>(editing?.category ?? null);
  const [service, setService] = useState<CategoryService>(
    () =>
      editing?.service ?? {
        key: crypto.randomUUID().slice(0, 8),
        enabled: false,
        title: name,
        description: '',
        photoId: null,
      },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (patch: Partial<CategoryService>) => {
    setError(null);
    setService(current => ({ ...current, ...patch }));
  };
  const photos = photosFor(library, category);
  const labelOf = (photo: Photo) =>
    photos.filter(p => p.title === photo.title).length > 1 ? `${photo.title} · ${photo.file}` : photo.title;
  const photo = photos.find(p => p._id === service.photoId);
  const moved = editing !== null && category?._id !== editing.category._id;
  const changed = !editing || moved || JSON.stringify(service) !== JSON.stringify(editing.service);

  const submit = async () => {
    if (!category) {
      setError('Elige la categoría del servicio.');

      return;
    }

    const others = library.categories.flatMap(c => c.services).filter(s => s !== editing?.service);
    const problem = servicesError(
      [service],
      others.map(s => s.title),
    );

    setError(problem);

    if (problem) return;

    setBusy(true);

    try {
      if (moved) await onSave({ type: 'service', id: editing.category._id, toId: category._id, service });
      else {
        await saveServices(
          onSave,
          category,
          editing ? category.services.map(s => (s.key === service.key ? service : s)) : [...category.services, service],
        );
      }

      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      id='service'
      title={editing ? 'Editar servicio' : 'Nuevo servicio'}
      isOpen
      onClose={() => !busy && onClose()}
      error={error}
      actions={
        <>
          <Button color='primary' variant='text' size='small' onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button color='primary' size='small' onClick={() => void submit()} disabled={!changed} isLoading={busy}>
            {editing ? (
              <>
                <LuCheck /> Guardar en Sanity
              </>
            ) : (
              <>
                <LuPlus /> Crear servicio
              </>
            )}
          </Button>
        </>
      }
    >
      <div className='flex flex-col gap-3.5'>
        <Input
          name='service-title'
          label='Título'
          value={service.title}
          setValue={title => set({ title })}
          placeholder='Boda'
        />
        <Select
          name='service-category'
          label='Categoría'
          placeholder='Elige una categoría'
          options={library.categories.map(c => c.label)}
          value={category?.label ?? null}
          setValue={label => {
            setError(null);
            setCategory(library.categories.find(c => c.label === label) ?? null);
          }}
        />
        <div className='flex items-end gap-3'>
          <div className='min-w-0 flex-1'>
            <Select
              name='service-photo'
              label='Foto'
              placeholder='Elige una foto'
              options={photos.map(labelOf)}
              value={photo ? labelOf(photo) : null}
              setValue={value => set({ photoId: photos.find(p => labelOf(p) === value)?._id ?? null })}
            />
          </div>
          <ServicePhoto url={photo?.previewUrl ?? null} className='h-16 w-24' />
        </div>
        <Textarea
          name='service-description'
          label='Descripción para el portafolio'
          rows={3}
          value={service.description}
          setValue={description => set({ description })}
          placeholder='Para quién es y qué incluye'
        />
        <div className='flex flex-col gap-1.5 border-t border-border pt-3.5'>
          <Switch
            name='service-enabled'
            label='Mostrar en el portafolio'
            color='accent'
            size='small'
            value={service.enabled}
            setValue={enabled => set({ enabled })}
          />
          <span className='t-small text-smoke'>
            {service.enabled
              ? 'Sale en linanieto.com (Servicios y Cotizar) la próxima vez que publiques desde Fotos.'
              : 'Solo lo ves aquí, para tus presupuestos.'}
          </span>
        </div>
      </div>
    </Dialog>
  );
};

type DeleteServiceDialogProps = {
  target: SanityService;
  /** How many quotes use it. */
  quotes: number;
  onSave: Save;
  onClose: () => void;
};

/** "Eliminar servicio": out of Sanity. Its template and its quotes stay on this computer. */
export const DeleteServiceDialog = ({ target, quotes, onSave, onClose }: DeleteServiceDialogProps) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { category, service } = target;

  const remove = async () => {
    setBusy(true);
    setError(null);

    try {
      await saveServices(
        onSave,
        category,
        category.services.filter(s => s.key !== service.key),
      );
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog
      id='service-delete'
      title='¿Eliminar el servicio?'
      voice={service.title}
      isOpen
      onClose={() => !busy && onClose()}
      error={error}
      actions={
        <>
          <Button color='primary' variant='text' size='small' onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button color='alert' variant='solid' size='small' onClick={() => void remove()} isLoading={busy}>
            Eliminar servicio
          </Button>
        </>
      }
    >
      <p className='t-body text-ash'>
        Deja de estar en los presupuestos nuevos y en Tarifas
        {service.enabled && ', y sale de linanieto.com la próxima vez que publiques'}.{' '}
        {quotes > 0 &&
          (quotes === 1
            ? 'El presupuesto que lo usa no cambia. '
            : `Los ${quotes} presupuestos que lo usan no cambian. `)}
        Si más adelante creas otro con el mismo título, recupera sus conceptos y valores.
      </p>
    </Dialog>
  );
};
