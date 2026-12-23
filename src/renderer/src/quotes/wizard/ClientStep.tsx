import { DatePicker, Input, Select } from 'polpo/components';
import { LuPlus, LuX } from 'react-icons/lu';

import { formatMoney, quoteTotals } from '../../../../shared/quote-math';
import {
  BLANK_SERVICE,
  DELIVERY_OPTIONS,
  SOURCE_OPTIONS,
  WEDDING_MOMENTS,
  clientShortName,
  isWedding,
  type Person,
  type Quote,
  type QuoteClient,
  type QuoteEvent,
} from '../../../../shared/quotes';
import { formatEventDate, plural } from '../format';
import { Chip, InfoRow, InfoSection } from '../parts';

import { BigFigure, ServicePhoto } from './parts';

/** A whole number typed in a text field ("10"), or null when it is empty. */
const wholeNumber = (text: string) => {
  const digits = text.replace(/\D/g, '').slice(0, 5);

  return digits ? Number(digits) : null;
};

const weeks = (count: number) => plural(count, 'semana', 'semanas');

const Section = ({ label }: { label: string }) => <span className='eyebrow pt-1'>{label}</span>;

type Props = {
  quote: Quote;
  onChange: (patch: Partial<Pick<Quote, 'client' | 'event'>>) => void;
};

/**
 * Figma 04 · Nuevo presupuesto — 2 Cliente y evento. The client is one or more people (a couple, a company): one
 * row of Nombre and Apellido each. Weddings add the guests and "Momentos que se cubren".
 */
export const ClientStep = ({ quote, onChange }: Props) => {
  const { client, event } = quote;
  const wedding = isWedding(quote);
  const setClient = (patch: Partial<QuoteClient>) => onChange({ client: { ...client, ...patch } });
  const setEvent = (patch: Partial<QuoteEvent>) => onChange({ event: { ...event, ...patch } });
  const setPerson = (index: number, patch: Partial<Person>) =>
    setClient({ people: client.people.map((person, i) => (i === index ? { ...person, ...patch } : person)) });

  return (
    <div className='flex flex-col gap-4'>
      <Section label={wedding ? 'La pareja' : 'El cliente'} />
      {client.people.map((person, index) => (
        // People have no id: their place in the list is their identity while editing.
        <div key={index} className='flex items-end gap-4'>
          <div className='flex-1'>
            <Input
              name={`person-${index}-first`}
              label={index === 0 ? 'Nombre' : undefined}
              value={person.firstName}
              setValue={firstName => setPerson(index, { firstName })}
              placeholder={wedding ? 'Ana' : 'Nombre o empresa'}
              autoFocus={index === 0 && !person.firstName}
            />
          </div>
          <div className='flex-1'>
            <Input
              name={`person-${index}-last`}
              label={index === 0 ? 'Apellido' : undefined}
              value={person.lastName}
              setValue={lastName => setPerson(index, { lastName })}
              placeholder={wedding ? 'Gómez' : 'Opcional para una empresa'}
            />
          </div>
          {client.people.length > 1 && (
            <button
              type='button'
              aria-label={`Quitar a ${person.firstName || 'esta persona'}`}
              onClick={() => setClient({ people: client.people.filter((_, i) => i !== index) })}
              className='mb-2 flex size-6 shrink-0 items-center justify-center rounded text-smoke hover:bg-raised hover:text-foreground'
            >
              <LuX className='size-3.5' />
            </button>
          )}
        </div>
      ))}
      {client.people.length < 6 && (
        <button
          type='button'
          onClick={() => setClient({ people: [...client.people, { firstName: '', lastName: '' }] })}
          className='-mt-1 flex items-center gap-1.5 self-start t-caption text-gold hover:underline'
        >
          <LuPlus className='size-[0.8125rem]' /> Agregar persona
        </button>
      )}
      <div className='grid grid-cols-2 gap-4'>
        <Input
          name='client-email'
          type='email'
          label='Correo electrónico'
          value={client.email}
          setValue={email => setClient({ email })}
          placeholder='nombre@correo.com'
        />
        <Input
          name='client-whatsapp'
          type='text'
          label='WhatsApp'
          value={client.whatsapp}
          setValue={whatsapp => setClient({ whatsapp })}
          placeholder='+57 310 456 7890'
        />
        <Select
          name='client-source'
          label='Cómo llegaron'
          options={SOURCE_OPTIONS}
          value={client.source || null}
          setValue={source => setClient({ source: source ?? '' })}
          placeholder='Elige una opción'
        />
      </div>
      <Section label={wedding ? 'El evento' : 'La sesión'} />
      <div className='grid grid-cols-2 gap-4'>
        <DatePicker
          name='event-date'
          label={wedding ? 'Fecha de la boda' : 'Fecha de la sesión'}
          value={event.date ?? ''}
          setValue={date => setEvent({ date: date || null })}
        />
        <Input
          name='event-place'
          label='Lugar'
          value={event.place}
          setValue={place => setEvent({ place })}
          placeholder='Hacienda en La Calera'
        />
      </div>
      <div className={wedding ? 'grid grid-cols-3 gap-4' : 'grid grid-cols-2 gap-4'}>
        <Input
          name='event-hours'
          label='Horas de cobertura'
          value={event.coverageHours === null ? '' : String(event.coverageHours)}
          setValue={hours => setEvent({ coverageHours: wholeNumber(hours) })}
          placeholder='10'
        />
        {wedding && (
          <Input
            name='event-guests'
            label='Invitados aproximados'
            value={event.guests === null ? '' : String(event.guests)}
            setValue={guests => setEvent({ guests: wholeNumber(guests) })}
            placeholder='120'
          />
        )}
        <Select
          name='event-delivery'
          label='Entrega'
          options={DELIVERY_OPTIONS.map(weeks)}
          value={event.deliveryWeeks ? weeks(event.deliveryWeeks) : null}
          setValue={value => setEvent({ deliveryWeeks: DELIVERY_OPTIONS.find(w => weeks(w) === value) ?? null })}
          placeholder='Elige'
        />
      </div>
      {wedding && (
        <div className='flex flex-col gap-2 pt-1'>
          <span className='t-label font-medium text-foreground'>Momentos que se cubren</span>
          <div className='flex flex-wrap gap-1.5'>
            {WEDDING_MOMENTS.map(moment => {
              const on = event.moments.includes(moment);

              return (
                <Chip
                  key={moment}
                  active={on}
                  onClick={() =>
                    setEvent({
                      moments: on
                        ? event.moments.filter(m => m !== moment)
                        : WEDDING_MOMENTS.filter(m => m === moment || event.moments.includes(m)),
                    })
                  }
                >
                  {moment}
                </Chip>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

/** Step 2's inspector: what was typed so far and the price the template gives. */
export const ClientInspector = ({ quote, photo }: { quote: Quote; photo: string | null }) => {
  const { event } = quote;
  const wedding = isWedding(quote);
  const { price } = quoteTotals(quote.groups, quote.pricing);
  const name = clientShortName(quote.client);

  return (
    <>
      <div className='flex flex-col'>
        <span className='eyebrow'>Resumen</span>
        <span className='font-title text-2xl font-extrabold tracking-[-0.01em] text-foreground'>
          {quote.serviceName}
        </span>
        <span className='truncate font-serif text-xl text-gold italic'>
          {name === 'Sin cliente' ? 'sin cliente todavía' : name}
        </span>
      </div>
      <ServicePhoto url={photo} blank={quote.serviceId === BLANK_SERVICE.id} className='h-30 w-full' />
      <InfoSection label={wedding ? 'Evento' : 'Sesión'}>
        <InfoRow label='Fecha' value={formatEventDate(event.date)} />
        <InfoRow label='Lugar' value={event.place || '—'} />
        <InfoRow label='Cobertura' value={event.coverageHours ? plural(event.coverageHours, 'hora', 'horas') : '—'} />
        {wedding && <InfoRow label='Momentos' value={`${event.moments.length} de ${WEDDING_MOMENTS.length}`} />}
      </InfoSection>
      <BigFigure
        label='Precio estimado'
        value={formatMoney(price)}
        note={
          quote.serviceId === BLANK_SERVICE.id
            ? 'Con los conceptos que agregues en Costos.'
            : `Con la plantilla de ${quote.serviceName.toLocaleLowerCase('es')}. Cambia al ajustar costos y margen.`
        }
      />
    </>
  );
};
