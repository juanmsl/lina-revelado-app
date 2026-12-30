import type { ReactNode } from 'react';

import { Button, Typography } from 'polpo/components';
import { LuFolder, LuImages, LuLock } from 'react-icons/lu';

import { describeWatermark, formatBytes } from './format';
import { versionLabel } from './version-label';

import type { PhotoVersions, WatermarkSettings } from '../../../../shared/api';

type Props = {
  data: PhotoVersions | null;
  /** Cloudinary could not be read: without `data` it offers to try again (the reason is above, in the page). */
  failed: boolean;
  onRetry: () => void;
  /** The name of the version shown. */
  preview: string;
  alt: string;
  watermark: WatermarkSettings | null;
  children?: ReactNode;
};

const OriginalRow = ({ icon, label, value }: { icon: ReactNode; label: string; value: string }) => (
  <div className='flex items-center gap-2 text-xs'>
    <span className='flex size-3.5 shrink-0 items-center justify-center text-smoke'>{icon}</span>
    <span className='min-w-0 flex-1 text-ash'>{label}</span>
    <span className='truncate font-code t-small'>{value}</span>
  </div>
);

/** The version the preview starts on: lina_thumb, or lina_page for a photo without watermark. */
export const defaultPreview = (watermarked: boolean) => (watermarked ? 'lina_thumb' : 'lina_page');

/**
 * Left column of "02 · Detalle de la foto": the chosen version with its label, the original's box, and
 * `children` below (Datos de toma). The versions table chooses what the preview shows.
 */
export const VersionPreview = ({ data, failed, onRetry, preview, alt, watermark, children }: Props) => {
  const shown = data?.versions.find(v => v.name === preview && v.needed) ?? null;

  return (
    <div className='flex w-[25rem] shrink-0 flex-col gap-3'>
      <div className='relative flex h-[33.25rem] items-center justify-center overflow-hidden rounded-lg bg-raised'>
        {shown?.url ? (
          <img
            key={shown.url}
            src={shown.url}
            alt={alt}
            draggable={false}
            className='size-full rounded-lg object-contain'
          />
        ) : !data && failed ? (
          <div className='flex flex-col items-center gap-3'>
            <Typography variant='small' noPadding className='text-smoke'>
              No se pudo leer Cloudinary
            </Typography>
            <Button color='primary' variant='outlined' size='small' onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        ) : (
          <Typography variant='small' noPadding className='text-smoke'>
            {data ? 'Esta versión aún no existe' : 'Leyendo Cloudinary…'}
          </Typography>
        )}
        {shown && (
          <div className='absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full bg-ink px-2.5 py-[5px] text-[0.625rem] whitespace-nowrap'>
            {shown.watermark && <span className='font-title t-small font-extrabold'>LN</span>}
            <span className='truncate font-code text-ash'>
              {versionLabel(shown.name)}
              {shown.watermark
                ? watermark
                  ? ` · ${describeWatermark(watermark)}`
                  : ' · marca de agua'
                : ' · sin marca de agua'}
            </span>
          </div>
        )}
      </div>
      {data && (
        <div className='flex flex-col gap-2 rounded-lg border border-border bg-background-paper p-3.5'>
          <OriginalRow icon={<LuLock />} label='Original' value='authenticated · sin URL pública' />
          <OriginalRow icon={<LuFolder />} label='public_id' value={data.original.publicId} />
          <OriginalRow
            icon={<LuImages />}
            label='Archivo'
            value={`${data.original.size} · ${formatBytes(data.original.bytes)}`}
          />
          {!data.original.matchesSanity && (
            <Typography variant='small' noPadding className='text-gold'>
              El tamaño en Sanity no coincide con el archivo en Cloudinary: vuelve a subirlo para corregirlo.
            </Typography>
          )}
        </div>
      )}
      {children}
    </div>
  );
};
