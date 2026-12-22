import { Button, Input, Select, Typography } from 'polpo/components';
import { useEffect, useRef, useState, type FocusEvent, type SyntheticEvent } from 'react';
import { LuLock, LuLockOpen, LuUndo2 } from 'react-icons/lu';

import {
  differentFields,
  POSITION_FIELDS,
  shotErrors,
  shotFacts,
  shotPatch,
  toFields,
  type ShotField,
  type ShotFields,
} from '../../../shared/shot';

import { ShotRows } from './ShotFacts';
import { Pill } from './StatusBadge';

import type { EditTarget, Photo, ShotData } from '../../../shared/api';

type FieldProps = { name: ShotField; label: string; options?: Array<string> };

type FormProps = {
  photo: Photo;
  original: ShotData;
  onSave: (target: EditTarget) => Promise<void>;
  /** Locks the box again, saved or not. */
  onClose: () => void;
  disabled: boolean;
};

const ShotForm = ({ photo, original, onSave, onClose, disabled }: FormProps) => {
  const [fields, setFields] = useState<ShotFields>(() => toFields(photo));
  const [touched, setTouched] = useState<Array<ShotField>>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);

  const saved = toFields(photo);
  const originalFields = toFields(original);
  const edited = differentFields(fields, originalFields);
  const errors = shotErrors(fields, saved);
  const canSave = differentFields(fields, saved).length > 0 && Object.keys(errors).length === 0;

  const touch = (names: ReadonlyArray<ShotField>) => setTouched(current => [...new Set([...current, ...names])]);

  useEffect(() => {
    form.current?.querySelector('input')?.focus();
  }, []);

  /*
   * Esc cancels from inside the box or with nothing focused; in another field, a dialog or an open menu it is not
   * for this form. It listens in the capture phase, before Polpo closes that menu.
   */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;

      if (event.key !== 'Escape' || saving || document.querySelector('[role="dialog"], .select-options')) return;

      if (target === document.body || form.current?.contains(target)) onClose();
    };

    window.addEventListener('keydown', onKeyDown, true);

    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose, saving]);

  const submit = async (event: SyntheticEvent) => {
    event.preventDefault();

    if (!canSave || saving || disabled) {
      touch(Object.keys(errors) as Array<ShotField>);

      return;
    }

    setSaving(true);
    setError(null);

    try {
      await onSave({ type: 'photo', id: photo._id, patch: shotPatch(fields, photo) });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const reset = () => {
    setFields(originalFields);
    setTouched([]);
  };

  /** The position is checked as a whole, once the focus leaves its two rows. */
  const leavePosition = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) touch(POSITION_FIELDS);
  };

  const field = ({ name, label, options }: FieldProps) => {
    const message = touched.includes(name) ? errors[name] : undefined;
    const setValue = (value: string) => setFields(current => ({ ...current, [name]: value }));

    return (
      <div className='flex min-w-0 flex-col gap-[0.3125rem]'>
        {options ? (
          <Select
            name={name}
            label={label}
            options={options}
            value={fields[name]}
            setValue={(value: string | null) => value && setValue(value)}
          />
        ) : (
          <Input
            name={name}
            label={label}
            value={fields[name]}
            setValue={setValue}
            onBlur={() => !POSITION_FIELDS.some(n => n === name) && touch([name])}
            invalid={Boolean(message)}
            error={message}
          />
        )}
        {!message && edited.includes(name) && fields[name] !== originalFields[name] && (
          <span className='font-code text-[0.625rem] text-smoke'>Original: {originalFields[name] || 'sin dato'}</span>
        )}
      </div>
    );
  };

  return (
    <form ref={form} onSubmit={submit} className='shot-form flex flex-col gap-2.5'>
      <div className='flex flex-col gap-3'>
        <div className='grid grid-cols-2 items-start gap-2.5'>
          {field({ name: 'iso', label: 'ISO' })}
          {field({ name: 'exposure', label: 'Exposición (s)' })}
        </div>
        <div className='grid grid-cols-2 items-start gap-2.5'>
          {field({ name: 'aperture', label: 'Apertura (f/)' })}
          {field({ name: 'focalLength', label: 'Distancia focal (mm)' })}
        </div>
        <div onBlur={leavePosition} className='flex flex-col gap-3'>
          <div role='group' aria-label='Latitud' className='grid grid-cols-3 items-start gap-2.5'>
            {field({ name: 'latDegrees', label: 'Latitud (°)' })}
            {field({ name: 'latMinutes', label: 'Minutos' })}
            {field({ name: 'latHemisphere', label: 'Hemisferio', options: ['N', 'S'] })}
          </div>
          <div role='group' aria-label='Longitud' className='grid grid-cols-3 items-start gap-2.5'>
            {field({ name: 'lngDegrees', label: 'Longitud (°)' })}
            {field({ name: 'lngMinutes', label: 'Minutos' })}
            {field({ name: 'lngHemisphere', label: 'Hemisferio', options: ['E', 'O'] })}
          </div>
        </div>
        {field({ name: 'altitude', label: 'Altitud (m)' })}
      </div>
      <span className='t-small text-smoke'>
        Solo cambia lo que muestra linanieto.com. El archivo original no se modifica.
      </span>
      {error && (
        <Typography variant='small' noPadding className='text-alert-500'>
          {error}
        </Typography>
      )}
      <div className='flex items-center gap-2'>
        <Button
          type='button'
          variant='outlined'
          color='primary'
          size='small'
          disabled={edited.length === 0 || saving}
          onClick={reset}
        >
          <LuUndo2 /> Restablecer
        </Button>
        <span className='flex-1' />
        <Button type='button' variant='text' color='primary' size='small' disabled={saving} onClick={onClose}>
          Cancelar
        </Button>
        <Button type='submit' color='primary' size='small' disabled={!canSave || disabled} isLoading={saving}>
          Actualizar
        </Button>
      </div>
    </form>
  );
};

type Props = {
  photo: Photo;
  onSave: (target: EditTarget) => Promise<void>;
  /** While the photo's file is being replaced, which may change these values. */
  disabled?: boolean;
};

/**
 * "Datos de toma" of 02 (Figma component of that name): locked until "Editar". Its form is apart from "Datos de la
 * foto", so saving one leaves the other's unsaved changes alone. Give it a `key` per photo: it always opens locked.
 */
export const ShotDataCard = ({ photo, onSave, disabled = false }: Props) => {
  const [editing, setEditing] = useState(false);
  const card = useRef<HTMLElement>(null);
  const wasEditing = useRef(false);

  // The fields go away with the focus in them: give it back to "Editar".
  useEffect(() => {
    if (wasEditing.current && !editing) card.current?.querySelector('button')?.focus();

    wasEditing.current = editing;
  }, [editing]);

  const original = photo.shotOriginal ?? photo;
  const facts = shotFacts(photo, original);
  const isEdited = facts.some(fact => fact.original !== undefined);

  return (
    <section
      ref={card}
      aria-labelledby='shot-data'
      className='flex flex-col gap-2.5 rounded-lg border border-border bg-background-paper p-3.5'
    >
      <header className='flex min-h-7 items-center gap-2'>
        {editing ? (
          <LuLockOpen aria-hidden className='size-3 shrink-0 text-gold' />
        ) : (
          <LuLock aria-hidden className='size-3 shrink-0 text-smoke' />
        )}
        <h2 id='shot-data' className='m-0 eyebrow'>
          Datos de toma
        </h2>
        {!editing && isEdited && <Pill tone='changed'>Editado</Pill>}
        <span className='flex-1' />
        {!editing && (
          <Button
            type='button'
            variant='outlined'
            color='primary'
            size='small'
            className='shot-edit'
            disabled={disabled}
            onClick={() => setEditing(true)}
          >
            <LuLockOpen /> Editar
          </Button>
        )}
      </header>
      {editing ? (
        <ShotForm
          photo={photo}
          original={original}
          onSave={onSave}
          onClose={() => setEditing(false)}
          disabled={disabled}
        />
      ) : facts.length ? (
        <ShotRows facts={facts} />
      ) : (
        <span className='t-caption text-smoke'>
          Esta foto no trae datos de cámara. Con «Editar» puedes escribirlos.
        </span>
      )}
    </section>
  );
};
