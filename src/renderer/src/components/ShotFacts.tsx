import { LuCamera } from 'react-icons/lu';

import { shotFacts, type ShotFact } from '../../../shared/shot';

import type { ShotData } from '../../../shared/api';

/** The rows of "Datos de toma". An edited one shows its original struck through before the current value. */
export const ShotRows = ({ facts }: { facts: Array<ShotFact> }) => (
  <div className='flex flex-col gap-2'>
    {facts.map(({ label, value, original }) => (
      <div key={label} className='flex items-baseline justify-between gap-3'>
        <span className='shrink-0 t-label text-ash'>{label}</span>
        <span className='text-right font-code t-small text-foreground'>
          {original !== undefined && (
            <>
              <del className='text-smoke'>
                <span className='sr-only'>original </span>
                {original ?? '—'}
              </del>
              <span aria-hidden className='text-smoke'>
                {' → '}
              </span>
              <span className='sr-only'> ahora </span>
            </>
          )}
          {value ?? '—'}
        </span>
      </div>
    ))}
  </div>
);

/** "Datos de toma": what the camera saved about the shot, or a note when it saved nothing. */
export const ShotFacts = ({ shot, empty }: { shot: ShotData; empty: string }) => {
  const facts = shotFacts(shot);

  return (
    <section className='flex flex-col gap-3'>
      <span className='eyebrow'>Datos de toma</span>
      {facts.length ? (
        <ShotRows facts={facts} />
      ) : (
        <span className='flex items-center gap-1.5 t-small text-smoke'>
          <LuCamera className='size-3' /> {empty}
        </span>
      )}
    </section>
  );
};
