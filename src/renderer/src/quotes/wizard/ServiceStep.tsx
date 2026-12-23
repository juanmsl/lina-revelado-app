import { Button } from 'polpo/components';
import { cn } from 'polpo/helpers';
import { LuCheck } from 'react-icons/lu';

import { formatMoney, quoteTotals } from '../../../../shared/quote-math';
import { conceptCount, pricingFromDefaults, type ServiceRates } from '../../../../shared/quotes';
import { compactMoney, plural, type PhotoOf } from '../format';
import { InfoRow, InfoSection } from '../parts';

import { ServicePhoto } from './parts';

/** The card's second line: "18 conceptos · $ 9,4 M" (its base cost), "Sin conceptos" or "Sin plantilla". */
const cardDetail = (service: ServiceRates | null) => {
  if (!service) return 'Sin plantilla';

  const concepts = conceptCount(service.groups);

  if (!concepts) return 'Sin conceptos';

  const { directCost } = quoteTotals(service.groups, pricingFromDefaults(service.defaults));

  return `${plural(concepts, 'concepto', 'conceptos')} · ${compactMoney(directCost)}`;
};

/** Figma "Tarjeta de servicio" (Seleccionada No / Sí). */
const ServiceCard = ({
  service,
  photo,
  selected,
  onSelect,
}: {
  service: ServiceRates | null;
  photo: string | null;
  selected: boolean;
  onSelect: () => void;
}) => (
  <button
    type='button'
    aria-pressed={selected}
    onClick={onSelect}
    className='group flex w-[10.1875rem] flex-col gap-2 text-left'
  >
    <div className='relative'>
      <ServicePhoto
        url={photo}
        blank={!service}
        className={cn(
          'h-[6.875rem] w-full transition-opacity',
          selected ? 'outline-2 outline-gold' : 'group-hover:opacity-85',
        )}
      />
      {selected && (
        <span className='absolute top-2 right-2 flex size-5 items-center justify-center rounded-full bg-gold text-ink'>
          <LuCheck className='size-3' strokeWidth={3} />
        </span>
      )}
    </div>
    <span className='flex flex-col gap-0.5'>
      <span className='t-label font-semibold text-foreground'>{service?.name ?? 'En blanco'}</span>
      <span className='font-code t-small text-smoke'>{cardDetail(service)}</span>
    </span>
  </button>
);

type Props = {
  services: Array<ServiceRates>;
  photoOf: PhotoOf;
  /** The chosen service's id, or null for "En blanco". */
  pick: string | null;
  setPick: (id: string | null) => void;
};

/** Figma 03 · Nuevo presupuesto — 1 Servicio: one card per service offered in Sanity, with its photo, and "En blanco". */
export const ServiceStep = ({ services, photoOf, pick, setPick }: Props) => (
  <div className='flex flex-col gap-[1.125rem]'>
    <p className='t-label text-ash'>
      Elige el tipo de sesión. Se carga su plantilla de conceptos con tus tarifas, y después puedes cambiar todo.
    </p>
    <div className='flex flex-wrap gap-x-5 gap-y-[1.375rem]'>
      {services.map(service => (
        <ServiceCard
          key={service.id}
          service={service}
          photo={photoOf(service.id)}
          selected={pick === service.id}
          onSelect={() => setPick(service.id)}
        />
      ))}
      <ServiceCard service={null} photo={null} selected={pick === null} onSelect={() => setPick(null)} />
    </div>
  </div>
);

/** Step 1's inspector: the template's rubros and what it costs with the current rates. */
export const ServiceInspector = ({
  service,
  photo,
  onRates,
}: {
  service: ServiceRates | null;
  photo: string | null;
  onRates: () => void;
}) => {
  const totals =
    service && conceptCount(service.groups) ? quoteTotals(service.groups, pricingFromDefaults(service.defaults)) : null;

  return (
    <>
      <div className='flex flex-col'>
        <span className='eyebrow'>Plantilla</span>
        <span className='font-title text-2xl font-extrabold tracking-[-0.01em] text-foreground'>
          {service?.name ?? 'En blanco'}
        </span>
        {!service && <span className='font-serif text-xl text-gold italic'>sin plantilla</span>}
      </div>
      <ServicePhoto url={photo} blank={!service} className='h-30 w-full' />
      {service && service.groups.length > 0 ? (
        <InfoSection label='Rubros'>
          {service.groups.map(group => (
            <InfoRow key={group.id} label={group.name} value={plural(group.concepts.length, 'concepto', 'conceptos')} />
          ))}
        </InfoSection>
      ) : (
        <p className='t-caption text-ash'>
          {service
            ? `${service.name} todavía no tiene conceptos en Tarifas. Puedes agregarlos en el paso Costos.`
            : 'Empiezas sin conceptos: los agregas en el paso Costos, con los valores por defecto.'}
        </p>
      )}
      {totals && (
        <InfoSection label='Con tus tarifas'>
          <InfoRow label='Costo base' value={formatMoney(totals.directCost)} />
          <InfoRow label='Precio sugerido' value={formatMoney(totals.price)} strong />
        </InfoSection>
      )}
      {service?.offered && (
        <Button color='primary' variant='outlined' size='small' fullWidth onClick={onRates}>
          Editar la plantilla en Tarifas
        </Button>
      )}
    </>
  );
};
