import type { ReactNode } from 'react';

import { Input, Switch, Textarea } from 'polpo/components';

import { EditForm, required } from './EditForm';

import type { EditTarget, Photo } from '../../../shared/api';

type Props = {
  photo: Photo;
  onSave: (target: EditTarget) => Promise<void>;
  /** `stack` in the inspector (01), `card` in 02 · Detalle de la foto, with `aside` on the left. */
  layout?: 'stack' | 'card';
  aside?: ReactNode;
};

/**
 * "Datos para el sitio": the photo fields linanieto.com shows (Título, Descripción, Lugar, Altitud, Foto
 * provisional). The altitude is only in the inspector: 02 edits it in "Datos de toma" (ShotDataCard). Shared by the inspector and 02; both save only the changed fields. Give it a `key` per photo so
 * it starts from the saved values.
 */
export const PhotoForm = ({ photo, onSave, layout = 'stack', aside }: Props) => (
  <EditForm
    layout={layout}
    aside={aside}
    defaultValues={{
      title: photo.title,
      description: photo.description,
      region: photo.region ?? '',
      ...(layout === 'stack' && { altitude: photo.altitude ?? '' }),
      provisional: photo.provisional,
    }}
    onSubmit={patch => onSave({ type: 'photo', id: photo._id, patch })}
  >
    {layout === 'card' && <span className='eyebrow'>Datos para el sitio</span>}
    <Input.Controller name='title' label='Título' rules={required} />
    <Textarea.Controller
      name='description'
      label='Descripción (alt)'
      rows={layout === 'card' ? 2 : 3}
      rules={required}
    />
    {layout === 'card' ? (
      <Input.Controller name='region' label='Lugar' placeholder='Puerto Nariño, Amazonas' />
    ) : (
      <div className='grid grid-cols-[1fr_7rem] gap-3'>
        <Input.Controller name='region' label='Lugar' placeholder='Puerto Nariño, Amazonas' />
        <Input.Controller name='altitude' label='Altitud' placeholder='80m' />
      </div>
    )}
    <Switch.Controller name='provisional' label='Foto provisional' color='accent' size='small' />
  </EditForm>
);
