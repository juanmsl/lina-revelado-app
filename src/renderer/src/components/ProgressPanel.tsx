import { Typography } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useEffect, useState } from 'react';
import { LuCheck, LuCircleAlert, LuLoaderCircle, LuX } from 'react-icons/lu';

import { api } from '../api';

import { Pill } from './StatusBadge';

import type { Progress } from '../../../shared/api';

const TITLES: Record<Progress['task'], string> = {
  upload: 'Subiendo a Cloudinary',
  watermark: 'Marca de agua',
  regenerate: 'Regenerando versiones',
  publish: 'Publicando',
  delete: 'Eliminando foto',
};

type Entry = Progress & { at: number };

/**
 * Floating panel with the progress of long tasks (uploads, watermark,
 * regeneration, publishing), fed by the main process. It hides a few seconds
 * after everything finished; errors stay until closed.
 */
export const ProgressPanel = () => {
  const [entries, setEntries] = useState<Array<Entry>>([]);

  useEffect(
    () =>
      api.onProgress(progress =>
        setEntries(list => {
          const key = `${progress.task}:${progress.id ?? ''}`;

          return [...list.filter(e => `${e.task}:${e.id ?? ''}` !== key), { ...progress, at: Date.now() }].slice(-8);
        }),
      ),
    [],
  );

  const running = entries.some(e => e.stage === 'running');
  const failed = entries.some(e => e.stage === 'error');

  useEffect(() => {
    if (running || failed || entries.length === 0) return undefined;

    const timer = setTimeout(() => setEntries([]), 5000);

    return () => clearTimeout(timer);
  }, [entries, running, failed]);

  if (entries.length === 0) return null;

  const last = entries.at(-1)!;
  // Deleting a selection is one task, without a photo's ID.
  const title = last.task === 'delete' && !last.id ? 'Eliminando fotos' : TITLES[last.task];
  const done = entries.filter(e => e.stage !== 'running').length;

  return (
    <div
      role='status'
      className='fixed bottom-6 left-[17.5rem] z-50 flex w-[26rem] flex-col overflow-hidden rounded-xl border border-border bg-raised shadow-2xl shadow-black/60'
    >
      <div className='flex items-center gap-2 px-4 py-3'>
        {running ? (
          <LuLoaderCircle className='size-4 animate-spin text-gold' />
        ) : failed ? (
          <LuCircleAlert className='size-4 text-coral' />
        ) : (
          <LuCheck className='size-4 text-moss' />
        )}
        <Typography variant='label' noPadding className='flex-1 font-semibold'>
          {title}
        </Typography>
        {entries.length > 1 && (
          <span className='font-code t-small text-smoke'>
            {done} de {entries.length}
          </span>
        )}
        {!running && (
          <button
            type='button'
            aria-label='Cerrar'
            onClick={() => setEntries([])}
            className='text-ash hover:text-foreground'
          >
            <LuX className='size-4' />
          </button>
        )}
      </div>
      <div className='mx-4 mb-3 h-1 overflow-hidden rounded-sm bg-graphite'>
        <div
          className='h-full rounded-sm bg-prussian transition-[width]'
          style={{ width: `${(running ? done / entries.length : 1) * 100}%` }}
        />
      </div>
      <ul className='flex max-h-64 flex-col overflow-y-auto border-t border-border'>
        {entries.map(entry => (
          <li
            key={`${entry.task}:${entry.id ?? ''}`}
            className='flex items-center gap-3 border-b border-border/60 px-4 py-2.5 last:border-0'
          >
            <span className={cn('min-w-0 flex-1 t-small', entry.stage === 'error' ? 'text-coral' : 'text-ash')}>
              {entry.message}
            </span>
            {entry.stage === 'running' ? (
              <Pill tone='busy'>En curso</Pill>
            ) : entry.stage === 'done' ? (
              <Pill tone='ok'>Lista</Pill>
            ) : (
              <Pill tone='alert'>Error</Pill>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
