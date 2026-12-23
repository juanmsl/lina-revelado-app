import { Input, Select, Switch, Textarea } from 'polpo/components';
import { useController } from 'react-hook-form';
import { LuImageOff } from 'react-icons/lu';

import { serviceError } from '../../../shared/service';

import type { Category, CategoryService, Library } from '../../../shared/api';

type Props = { category: Category; library: Library };

/**
 * "Servicio": the `service` field of the category's form. The switch offers the category on linanieto.com/servicios
 * and shows what that page needs: title, description and one of the category's photos.
 */
export const ServiceFields = ({ category, library }: Props) => {
  const { field, fieldState } = useController<{ service: CategoryService }, 'service'>({
    name: 'service',
    rules: { validate: service => serviceError(service) ?? true },
  });
  const service = field.value;
  const set = (patch: Partial<CategoryService>) => field.onChange({ ...service, ...patch });

  const keys = new Set(library.projects.filter(p => p.categoryId === category._id).flatMap(p => p.photoKeys));
  // The chosen photo stays in the list even if it moved to another category.
  const photos = library.photos.filter(p => keys.has(p.key) || p._id === service.photoId);
  const labelOf = (photo: (typeof photos)[number]) =>
    photos.filter(p => p.title === photo.title).length > 1 ? `${photo.title} · ${photo.file}` : photo.title;
  const chosen = photos.find(p => p._id === service.photoId);

  return (
    <section aria-label='Servicio' className='flex flex-col gap-3'>
      <span className='eyebrow'>Servicio</span>
      <Switch
        name='service-enabled'
        label='Ofrecer como servicio'
        color='accent'
        size='small'
        value={service.enabled}
        setValue={enabled => set({ enabled })}
      />
      {service.enabled && (
        <>
          <Input
            name='service-title'
            label='Título del servicio'
            value={service.title}
            setValue={title => set({ title })}
            placeholder='Paisaje y naturaleza'
          />
          <Textarea
            name='service-description'
            label='Descripción del servicio'
            rows={3}
            value={service.description}
            setValue={description => set({ description })}
            placeholder='Para quién es y qué incluye'
          />
          {photos.length ? (
            <>
              <Select
                name='service-photo'
                label='Foto del servicio'
                placeholder='Elige una foto'
                options={photos.map(labelOf)}
                value={chosen ? labelOf(chosen) : null}
                setValue={value => set({ photoId: photos.find(p => labelOf(p) === value)?._id ?? null })}
              />
              {chosen && (
                <div className='flex aspect-[280/180] items-center justify-center overflow-hidden rounded-md bg-raised text-smoke'>
                  {chosen.previewUrl ? (
                    <img src={chosen.previewUrl} alt={chosen.description} className='size-full object-cover' />
                  ) : (
                    <LuImageOff className='size-5' />
                  )}
                </div>
              )}
            </>
          ) : (
            <span className='t-small text-smoke'>
              Esta categoría todavía no tiene fotos: agrega una a uno de sus proyectos para elegirla.
            </span>
          )}
        </>
      )}
      <span className='t-small text-smoke'>
        {service.enabled
          ? 'Sale en linanieto.com/servicios al publicar, en el orden de las categorías.'
          : 'No sale en linanieto.com/servicios.'}
      </span>
      {fieldState.error && (
        <span role='alert' className='t-small text-coral'>
          {fieldState.error.message}
        </span>
      )}
    </section>
  );
};
