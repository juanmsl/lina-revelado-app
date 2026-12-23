import { cn } from 'polpo/helpers';

import { formatMoney } from '../../../shared/quote-math';

import { STATUS_DOT } from './StatusPill';
import { monthName } from './format';

import type { QuoteRow, StatusFilter } from './QuoteList';
import type { ServiceRates } from '../../../shared/quotes';

/**
 * What the Cotizador shows: the list (all, by status or by service), Tarifas, or the wizard on a new quote
 * (`quoteId` null) or a draft. `key` starts the wizard afresh on every "Nuevo presupuesto".
 */
export type QuotesPlace =
  | { kind: 'list'; status: StatusFilter; serviceId: string | null }
  | { kind: 'rates' }
  | { kind: 'studio' }
  | { kind: 'wizard'; quoteId: string | null; key: number }
  /** 09: the PDF was just saved. */
  | { kind: 'sent'; quoteId: string; path: string; size: number }
  /** 10: a quote that was sent. */
  | { kind: 'detail'; quoteId: string };

const STATUSES: Array<{ id: Exclude<StatusFilter, 'all'>; label: string }> = [
  { id: 'draft', label: 'Borradores' },
  { id: 'sent', label: 'Enviados' },
  { id: 'accepted', label: 'Aceptados' },
  { id: 'expired', label: 'Vencidos' },
];

type NavItemProps = {
  label: string;
  count?: number;
  dot?: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
};

/** Figma "Elemento de navegación": text, count and an optional status dot. */
const NavItem = ({ label, count, dot, active = false, disabled = false, onClick }: NavItemProps) => (
  <button
    type='button'
    disabled={disabled}
    onClick={onClick}
    aria-current={active ? 'page' : undefined}
    className={cn(
      'flex w-full items-center gap-2 rounded-md px-2.5 py-[0.4375rem] text-left transition-colors',
      active ? 'bg-raised' : !disabled && 'hover:bg-raised/60',
    )}
  >
    {dot && <span className={cn('size-[0.4375rem] shrink-0 rounded-full', dot)} />}
    <span className={cn('min-w-0 flex-1 truncate t-label font-medium', active ? 'text-foreground' : 'text-ash')}>
      {label}
    </span>
    {count !== undefined && <span className='font-code t-small text-smoke'>{count}</span>}
  </button>
);

const Section = ({ label, first = false }: { label: string; first?: boolean }) => (
  <span className={cn('eyebrow pb-1.5 pl-2.5', !first && 'pt-3.5')}>{label}</span>
);

/**
 * The month's card: quotes sent this month, how many of them were accepted ("cerrados") and what those add up to.
 */
const MonthCard = ({ rows }: { rows: Array<QuoteRow> }) => {
  const now = new Date();
  const sent = rows.filter(({ quote }) => {
    if (!quote.sentAt) return false;

    const at = new Date(quote.sentAt);

    return at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth();
  });
  const accepted = sent.filter(({ quote }) => quote.status === 'accepted');
  const share = sent.length ? accepted.length / sent.length : 0;

  return (
    <div className='flex flex-col gap-2 rounded-lg border border-border bg-background p-3'>
      <div className='flex items-baseline justify-between'>
        <span className='t-label font-medium text-foreground'>{monthName(now)}</span>
        <span className='font-code t-small text-smoke'>{Math.round(share * 100)} % cerrados</span>
      </div>
      <div className='h-1 overflow-hidden rounded-sm bg-raised'>
        <div className='h-full rounded-sm bg-gold' style={{ width: `${share * 100}%` }} />
      </div>
      <p className='font-code t-small text-smoke'>
        {sent.length} {sent.length === 1 ? 'enviado' : 'enviados'} · {accepted.length}{' '}
        {accepted.length === 1 ? 'aceptado' : 'aceptados'}
        <br />
        {formatMoney(accepted.reduce((sum, row) => sum + row.price, 0))} aceptados
      </p>
    </div>
  );
};

type Props = {
  rows: Array<QuoteRow>;
  /** Every service of Tarifas. One no longer offered shows only while it has quotes. */
  services: Array<ServiceRates>;
  place: QuotesPlace;
  onPlace: (place: QuotesPlace) => void;
};

/**
 * The Cotizador's sidebar (Figma 01): PRESUPUESTOS by status, POR SERVICIO, NEGOCIO (Tarifas, Datos del PDF) and the month's
 * card.
 */
export const QuotesSidebar = ({ rows, services, place, onPlace }: Props) => {
  const list = place.kind === 'list' ? place : null;
  const byStatus = (status: StatusFilter) =>
    status === 'all' ? rows.length : rows.filter(row => row.quote.status === status).length;

  return (
    <nav
      aria-label='Presupuestos'
      className='flex w-65 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border bg-background-paper px-3 pt-[1.125rem] pb-4'
    >
      <Section label='Presupuestos' first />
      <NavItem
        label='Todos'
        count={rows.length}
        active={list?.status === 'all' && !list.serviceId}
        onClick={() => onPlace({ kind: 'list', status: 'all', serviceId: null })}
      />
      {STATUSES.map(item => (
        <NavItem
          key={item.id}
          label={item.label}
          dot={item.id === 'expired' ? 'bg-smoke' : STATUS_DOT[item.id]}
          count={byStatus(item.id)}
          active={list?.status === item.id && !list.serviceId}
          onClick={() => onPlace({ kind: 'list', status: item.id, serviceId: null })}
        />
      ))}
      <Section label='Por servicio' />
      {services
        .filter(s => s.offered || rows.some(row => row.quote.serviceId === s.id))
        .map(service => (
          <NavItem
            key={service.id}
            label={service.name}
            count={rows.filter(row => row.quote.serviceId === service.id).length}
            active={list?.serviceId === service.id}
            onClick={() => onPlace({ kind: 'list', status: 'all', serviceId: service.id })}
          />
        ))}
      <Section label='Negocio' />
      <NavItem
        label='Tarifas'
        count={services.filter(s => s.offered).length}
        active={place.kind === 'rates'}
        onClick={() => onPlace({ kind: 'rates' })}
      />
      <NavItem label='Datos del PDF' active={place.kind === 'studio'} onClick={() => onPlace({ kind: 'studio' })} />
      <div className='min-h-4 flex-1' />
      {rows.length > 0 && <MonthCard rows={rows} />}
    </nav>
  );
};
