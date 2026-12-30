import { Button, Typography } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { useState } from 'react';
import { LuCheck, LuExternalLink, LuLink, LuRefreshCw, LuSun } from 'react-icons/lu';

import { api } from '../../api';
import { Pill } from '../StatusBadge';

import { formatBytes } from './format';
import { versionLabel } from './version-label';

import type { PhotoVersions, VersionInfo } from '../../../../shared/api';

type Props = {
  data: PhotoVersions | null;
  /** Cloudinary could not be read. */
  failed: boolean;
  /** Whether the photo carries the watermark (watermarked ladder and view) or only gets lina_page. */
  watermarked: boolean;
  preview: string;
  setPreview: (name: string) => void;
  /** Generates the missing versions; `isGenerating` while it runs, `disabled` while another action does. */
  onGenerate: () => void;
  isGenerating: boolean;
  disabled: boolean;
};

/** Column widths of the Figma "Fila de versión" (150, 70, 52, 96, 60, 100 px), then the actions. */
const COLUMNS: Array<[string, string]> = [
  ['Versión', 'w-[9.375rem]'],
  ['Límite', 'w-[4.375rem]'],
  ['Marca', 'w-[3.25rem]'],
  ['Resultado', 'w-[6rem]'],
  ['Peso', 'w-[3.75rem]'],
  ['Estado', 'w-[6.25rem]'],
];

const Status = ({ version }: { version: VersionInfo }) =>
  !version.needed ? (
    <Pill tone='muted'>No aplica</Pill>
  ) : version.generated ? (
    <Pill tone='ok'>Generada</Pill>
  ) : (
    <Pill tone='muted'>Pendiente</Pill>
  );

/** Open in the browser and copy the signed link of one version. */
const RowActions = ({ version }: { version: VersionInfo }) => {
  const [copied, setCopied] = useState(false);
  const url = version.url;

  const copy = async () => {
    if (!url) return;

    await api.copyText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className='flex items-center justify-end gap-1' onClick={e => e.stopPropagation()}>
      <Button
        variant='text'
        color='primary'
        size='small'
        forIcon
        disabled={!url}
        aria-label={`Abrir ${versionLabel(version.name)} en el navegador`}
        title='Abrir en el navegador'
        onClick={() => url && void api.openExternal(url)}
      >
        <LuExternalLink />
      </Button>
      <Button
        variant='text'
        color='primary'
        size='small'
        forIcon
        disabled={!url}
        aria-label={copied ? 'Enlace copiado' : `Copiar el enlace firmado de ${versionLabel(version.name)}`}
        title={copied ? 'Copiado' : 'Copiar enlace firmado'}
        onClick={() => void copy()}
      >
        {copied ? <LuCheck /> : <LuLink />}
      </Button>
    </div>
  );
};

/**
 * "Versiones" in 02 · Detalle de la foto: the named transformations of the photo and their state. A click on
 * a row (or Enter) shows that version in the preview; the chosen row stays highlighted.
 */
export const VersionsTable = ({
  data,
  failed,
  watermarked,
  preview,
  setPreview,
  onGenerate,
  isGenerating,
  disabled,
}: Props) => {
  const [copied, setCopied] = useState(false);
  const pending = data?.versions.filter(v => v.needed && !v.generated).length ?? 0;

  const copyUrls = async () => {
    const urls =
      data?.versions
        .filter(v => v.url)
        .map(v => `${versionLabel(v.name)}: ${v.url}`)
        .join('\n') ?? '';

    await api.copyText(urls);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className='flex min-w-0 flex-1 flex-col overflow-hidden rounded-[0.625rem] border border-border bg-background-paper'>
      <header className='flex flex-col gap-1 px-4 pt-4 pb-3.5'>
        <div className='flex items-center gap-2'>
          <div className='flex flex-1 items-baseline gap-2'>
            <Typography variant='header4' noPadding className='font-semibold'>
              Versiones
            </Typography>
            <span className='font-serif text-base italic'>
              <span className='text-ash'>7 transformaciones con nombre</span>
            </span>
          </div>
          <Button variant='text' color='primary' size='small' disabled={!data} onClick={() => void copyUrls()}>
            {copied ? <LuCheck /> : <LuLink />} {copied ? 'Copiadas' : 'Copiar URLs firmadas'}
          </Button>
        </div>
        <p className='text-xs'>
          <span className='text-smoke'>
            Solo estas versiones se pueden entregar (Strict transformations). Se generan al subir, para que nadie espere
            en la primera visita.
          </span>
        </p>
      </header>
      <table className='w-full border-collapse' aria-label='Versiones; elige una fila para verla en la vista previa'>
        <thead>
          <tr className='border-y border-border bg-ink text-left'>
            {COLUMNS.map(([label, width], i) => (
              <th key={label} className={cn('eyebrow py-2 pr-2.5 font-medium', width, i === 0 && 'pl-4')}>
                {label}
              </th>
            ))}
            <th className='pr-3'>
              <span className='sr-only'>Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody className='text-xs'>
          {data?.versions.map(v => (
            <tr
              key={v.name}
              onClick={() => v.needed && setPreview(v.name)}
              onKeyDown={e => {
                if (v.needed && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  setPreview(v.name);
                }
              }}
              tabIndex={v.needed ? 0 : undefined}
              aria-selected={v.needed ? preview === v.name : undefined}
              title={v.needed ? 'Ver en la vista previa' : undefined}
              className={cn(
                'h-13 border-b border-border outline-none focus-visible:bg-raised/60',
                v.needed && 'cursor-pointer hover:bg-raised/60',
                preview === v.name && 'bg-raised hover:bg-raised',
              )}
            >
              <td className='py-2.5 pr-2.5 pl-4'>
                <div className='font-code font-medium whitespace-nowrap'>{versionLabel(v.name)}</div>
                <div className='t-small whitespace-nowrap text-smoke'>{v.use}</div>
              </td>
              <td className='pr-2.5 font-code whitespace-nowrap text-ash'>{v.limit}</td>
              <td className={cn('pr-2.5', v.watermark ? 'text-ash' : 'text-gold')}>{v.watermark ? 'Sí' : 'No'}</td>
              <td className='pr-2.5 font-code whitespace-nowrap'>{v.needed ? v.size : '—'}</td>
              <td className='pr-2.5 font-code whitespace-nowrap text-ash'>{formatBytes(v.bytes)}</td>
              <td className='pr-2.5'>
                <Status version={v} />
              </td>
              <td className='pr-3'>
                <RowActions version={v} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!data && (
        <Typography variant='small' className='px-4 py-6 text-smoke'>
          {failed ? 'No se pudieron leer las versiones' : 'Leyendo Cloudinary…'}
        </Typography>
      )}
      <footer className='flex items-center gap-2.5 px-4 py-3'>
        <LuSun className='size-3.5 shrink-0 text-smoke' />
        <p className='min-w-0 flex-1 text-xs'>
          <span className='text-smoke'>
            {watermarked
              ? 'page no lleva marca de agua y solo se genera si la foto se marca como “sin marca”.'
              : 'Esta foto va sin marca de agua: solo se genera page; las versiones con marca no aplican.'}
          </span>
        </p>
        <Button
          variant='outlined'
          color='primary'
          size='small'
          isLoading={isGenerating}
          disabled={disabled || !data || pending === 0}
          title={pending === 0 ? 'Todas las versiones que usa esta foto ya existen' : undefined}
          onClick={onGenerate}
        >
          <LuRefreshCw /> Generar
        </Button>
      </footer>
    </section>
  );
};
