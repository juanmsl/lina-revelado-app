import { Input, Select, Switch, Textarea } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useRef, useState } from 'react';
import { useController } from 'react-hook-form';
import { LuChevronDown, LuGripVertical, LuImageOff, LuPlus } from 'react-icons/lu';

import { servicesError } from '../../../shared/service';
import { RowMenu } from '../quotes/costs/CostGroupsEditor';

import type { Category, CategoryService, Library, Photo } from '../../../shared/api';

const move = (services: Array<CategoryService>, from: number, to: number) => {
  const next = services.filter((_, i) => i !== from);

  next.splice(to, 0, services[from]);

  return next;
};

/** A new service, on: saving asks for what it is missing. */
const newService = (): CategoryService => ({
  key: crypto.randomUUID().slice(0, 8),
  enabled: true,
  title: '',
  description: '',
  photoId: null,
});

const ServicePhoto = ({ photo, className }: { photo: Photo | undefined; className: string }) => (
  <span className={cn('flex shrink-0 items-center justify-center overflow-hidden bg-raised text-smoke', className)}>
    {photo?.previewUrl ? (
      <img src={photo.previewUrl} alt='' draggable={false} className='size-full object-cover' />
    ) : (
      <LuImageOff className='size-4' aria-hidden />
    )}
  </span>
);

type FieldsProps = {
  service: CategoryService;
  photos: Array<Photo>;
  onChange: (patch: Partial<CategoryService>) => void;
};

/** An open service: whether it is on, and what the site and the Cotizador show of it. */
const ServiceFields = ({ service, photos, onChange }: FieldsProps) => {
  const labelOf = (photo: Photo) =>
    photos.filter(p => p.title === photo.title).length > 1 ? `${photo.title} · ${photo.file}` : photo.title;
  const chosen = photos.find(p => p._id === service.photoId);
  const name = `service-${service.key}`;

  return (
    <div className='flex flex-col gap-3 pt-1 pb-3 pl-[1.375rem]'>
      <Switch
        name={`${name}-enabled`}
        label='Activo'
        color='accent'
        size='small'
        value={service.enabled}
        setValue={enabled => onChange({ enabled })}
      />
      <Input
        name={`${name}-title`}
        label='Título'
        value={service.title}
        setValue={title => onChange({ title })}
        placeholder='Boda'
      />
      <Textarea
        name={`${name}-description`}
        label='Descripción'
        rows={3}
        value={service.description}
        setValue={description => onChange({ description })}
        placeholder='Para quién es y qué incluye'
      />
      {photos.length ? (
        <>
          <Select
            name={`${name}-photo`}
            label='Foto'
            placeholder='Elige una foto'
            options={photos.map(labelOf)}
            value={chosen ? labelOf(chosen) : null}
            setValue={value => onChange({ photoId: photos.find(p => labelOf(p) === value)?._id ?? null })}
          />
          {chosen && <ServicePhoto photo={chosen} className='aspect-[280/180] w-full rounded-md' />}
        </>
      ) : (
        <span className='t-small text-smoke'>
          Esta categoría todavía no tiene fotos: agrega una a uno de sus proyectos para elegirla.
        </span>
      )}
    </div>
  );
};

type Props = { category: Category; library: Library };

/**
 * "Servicios": the `services` field of the category's form, one row per service, that opens to edit it. Rows are
 * dragged by the grip or moved from the "···" menu. The ones on show on linanieto.com and in the Cotizador.
 */
export const CategoryServices = ({ category, library }: Props) => {
  const taken = library.categories
    .filter(c => c._id !== category._id)
    .flatMap(c => c.services.filter(s => s.enabled).map(s => s.title));
  const { field, fieldState } = useController<{ services: Array<CategoryService> }, 'services'>({
    name: 'services',
    rules: { validate: services => servicesError(services, taken) ?? true },
  });
  const services = field.value;
  const [open, setOpen] = useState<string | null>(null);
  const dragged = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const keys = new Set(library.projects.filter(p => p.categoryId === category._id).flatMap(p => p.photoKeys));

  const drop = (to: number) => {
    const from = dragged.current;

    dragged.current = null;
    setOver(null);

    if (from !== null && from !== to) field.onChange(move(services, from, to));
  };

  const add = () => {
    const service = newService();

    field.onChange([...services, service]);
    setOpen(service.key);
  };

  return (
    <section aria-label='Servicios' className='flex flex-col'>
      <span className='eyebrow pb-1.5'>Servicios</span>
      {services.map((service, i) => {
        const isOpen = open === service.key;
        const title = service.title.trim() || 'Servicio nuevo';

        return (
          <div
            key={service.key}
            data-service-row
            onDragOver={event => {
              if (dragged.current === null) return;

              event.preventDefault();
              setOver(i);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={event => {
              event.preventDefault();
              drop(i);
            }}
            className={cn('border-b border-border', over === i && 'bg-raised')}
          >
            <div className='flex items-center py-2'>
              <span
                draggable
                aria-hidden
                title='Arrastrar para reordenar'
                onDragStart={event => {
                  dragged.current = i;
                  event.dataTransfer.effectAllowed = 'move';

                  const row = event.currentTarget.closest('[data-service-row]');

                  if (row) event.dataTransfer.setDragImage(row, 12, 20);
                }}
                onDragEnd={() => {
                  dragged.current = null;
                  setOver(null);
                }}
                className='flex w-[1.375rem] shrink-0 cursor-grab text-smoke active:cursor-grabbing'
              >
                <LuGripVertical className='size-3' />
              </span>
              <button
                type='button'
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : service.key)}
                className='flex min-w-0 flex-1 items-center gap-2.5 text-left'
              >
                <ServicePhoto
                  photo={library.photos.find(p => p._id === service.photoId)}
                  className={cn('h-8 w-11 rounded', !service.enabled && 'opacity-50')}
                />
                <span className='flex min-w-0 flex-1 flex-col'>
                  <span className={cn('truncate t-label', service.enabled ? 'text-foreground' : 'text-ash')}>
                    {title}
                  </span>
                  <span className={cn('font-code t-small', service.enabled ? 'text-moss' : 'text-smoke')}>
                    {service.enabled ? 'Activo' : 'Inactivo'}
                  </span>
                </span>
                <LuChevronDown
                  aria-hidden
                  className={cn('mr-1 size-3.5 shrink-0 text-smoke transition-transform', isOpen && 'rotate-180')}
                />
              </button>
              <RowMenu
                id={`service-${service.key}-menu`}
                label={`Opciones de ${title}`}
                items={[
                  { label: 'Subir', disabled: i === 0, onClick: () => field.onChange(move(services, i, i - 1)) },
                  {
                    label: 'Bajar',
                    disabled: i === services.length - 1,
                    onClick: () => field.onChange(move(services, i, i + 1)),
                  },
                  {
                    label: 'Eliminar servicio',
                    danger: true,
                    onClick: () => field.onChange(services.filter(s => s.key !== service.key)),
                  },
                ]}
              />
            </div>
            {isOpen && (
              <ServiceFields
                service={service}
                // The chosen photo stays in the list even if it moved to another category.
                photos={library.photos.filter(p => keys.has(p.key) || p._id === service.photoId)}
                onChange={patch => field.onChange(services.map(s => (s.key === service.key ? { ...s, ...patch } : s)))}
              />
            )}
          </div>
        );
      })}
      <button
        type='button'
        onClick={add}
        className='flex items-center gap-1.5 self-start pt-2.5 pl-[1.375rem] t-caption text-gold hover:underline'
      >
        <LuPlus className='size-[0.8125rem]' /> Agregar servicio
      </button>
      <span className='pt-2.5 t-small text-smoke'>
        Los activos salen en el Cotizador y, al publicar, en linanieto.com (Servicios y Cotizar).
      </span>
      {fieldState.error && (
        <span role='alert' className='pt-2 t-small text-coral'>
          {fieldState.error.message}
        </span>
      )}
    </section>
  );
};
