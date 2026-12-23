import { Input } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useRef, useState } from 'react';
import { useController } from 'react-hook-form';
import { LuGripVertical, LuPlus } from 'react-icons/lu';

import { factsError, PHOTOS_LABEL } from '../../../shared/facts';
import { RowMenu } from '../quotes/costs/CostGroupsEditor';

import type { Fact } from '../../../shared/api';

const move = (facts: Array<Fact>, from: number, to: number) => {
  const next = facts.filter((_, i) => i !== from);

  next.splice(to, 0, facts[from]);

  return next;
};

/**
 * "Ficha del proyecto": the `facts` field of the project's form, one row per fact (label over value) in the site's
 * order. Rows are dragged by the grip or moved from the "···" menu. "Fotos" is read-only: the site counts it.
 */
export const ProjectFacts = ({ photoCount }: { photoCount: number }) => {
  const { field, fieldState } = useController<{ facts: Array<Fact> }, 'facts'>({
    name: 'facts',
    rules: { validate: facts => factsError(facts) ?? true },
  });
  const facts = field.value;
  const dragged = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  const set = (index: number, patch: Partial<Fact>) =>
    field.onChange(facts.map((fact, i) => (i === index ? { ...fact, ...patch } : fact)));

  const drop = (to: number) => {
    const from = dragged.current;

    dragged.current = null;
    setOver(null);

    if (from !== null && from !== to) field.onChange(move(facts, from, to));
  };

  return (
    <section aria-label='Ficha del proyecto' className='flex flex-col'>
      <span className='eyebrow pb-1.5'>Ficha del proyecto</span>
      {facts.map((fact, i) => (
        <div
          // Rows have no ID of their own, and their inputs keep no state: the position is enough.
          key={i}
          data-fact-row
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
          className={cn('flex items-center border-b border-border py-2', over === i && 'bg-raised')}
        >
          <span
            draggable
            aria-hidden
            title='Arrastrar para reordenar'
            onDragStart={event => {
              dragged.current = i;
              event.dataTransfer.effectAllowed = 'move';

              const row = event.currentTarget.closest('[data-fact-row]');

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
          <div className='cost-text project-fact flex min-w-0 flex-1 flex-col gap-0.5 pr-2'>
            <Input
              name={`fact-${i}-label`}
              aria-label={`Etiqueta del dato ${i + 1}`}
              value={fact.label}
              setValue={label => set(i, { label })}
              placeholder='Etiqueta (Lugar, Año, Cliente…)'
            />
            <Input
              name={`fact-${i}-value`}
              aria-label={`Valor del dato ${i + 1}`}
              value={fact.value}
              setValue={value => set(i, { value })}
              placeholder='Valor'
            />
          </div>
          <RowMenu
            id={`fact-${i}-menu`}
            label={`Opciones de ${fact.label || `el dato ${i + 1}`}`}
            items={[
              { label: 'Subir', disabled: i === 0, onClick: () => field.onChange(move(facts, i, i - 1)) },
              {
                label: 'Bajar',
                disabled: i === facts.length - 1,
                onClick: () => field.onChange(move(facts, i, i + 1)),
              },
              { label: 'Quitar dato', danger: true, onClick: () => field.onChange(facts.filter((_, n) => n !== i)) },
            ]}
          />
        </div>
      ))}
      <div className='flex items-baseline gap-2 border-b border-border py-2.5 pl-[1.375rem]'>
        <span className='t-small text-ash'>{PHOTOS_LABEL}</span>
        <span className='t-label text-foreground'>{photoCount}</span>
        <span className='ml-auto t-small text-smoke'>automático</span>
      </div>
      <button
        type='button'
        onClick={() => field.onChange([...facts, { label: '', value: '' }])}
        className='flex items-center gap-1.5 self-start pt-2.5 pl-[1.375rem] t-caption text-gold hover:underline'
      >
        <LuPlus className='size-[0.8125rem]' /> Agregar dato
      </button>
      {fieldState.error && (
        <span role='alert' className='pt-2 t-small text-coral'>
          {fieldState.error.message}
        </span>
      )}
    </section>
  );
};
