/** Dates as the Cotizador shows them (Spanish, Colombia), written by hand to match Figma exactly. */

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** `18 abr 2027` from an event day (`2027-04-18`), without time zones getting in the way. */
export const formatEventDate = (date: string | null) => {
  const match = date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  return match ? `${Number(match[3])} ${MONTHS[Number(match[2]) - 1]} ${match[1]}` : 'Sin fecha';
};

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const time = (date: Date) => {
  const hours = date.getHours();

  return `${hours % 12 || 12}:${String(date.getMinutes()).padStart(2, '0')} ${hours < 12 ? 'a. m.' : 'p. m.'}`;
};

/** `hoy, 4:05 p. m.`, `ayer, 9:30 a. m.`, `12 dic, 4:05 p. m.` or `12 dic 2025` for a moment of the activity. */
export const formatMoment = (iso: string, now = new Date()) => {
  const date = new Date(iso);
  const yesterday = new Date(now);

  yesterday.setDate(now.getDate() - 1);

  if (sameDay(date, now)) return `hoy, ${time(date)}`;

  if (sameDay(date, yesterday)) return `ayer, ${time(date)}`;

  const day = `${date.getDate()} ${MONTHS[date.getMonth()]}`;

  return date.getFullYear() === now.getFullYear() ? `${day}, ${time(date)}` : `${day} ${date.getFullYear()}`;
};

export const monthName = (date: Date) => MONTH_NAMES[date.getMonth()];

export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "hace un momento", "hace 5 min", "hace 2 h" or the moment itself: when a draft was last saved. */
export const savedAgo = (iso: string, now = new Date()) => {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);

  if (minutes < 1) return 'hace un momento';

  if (minutes < 60) return `hace ${minutes} min`;

  if (minutes < 12 * 60) return `hace ${Math.floor(minutes / 60)} h`;

  return formatMoment(iso, now);
};

/** "$ 9,4 M" or "$ 650 mil": a service's base cost on its card (step 1). */
export const compactMoney = (value: number) => {
  if (value >= 1_000_000) {
    const millions = Math.round(value / 100_000) / 10;

    return `$ ${millions.toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  }

  return `$ ${Math.round(value / 1000)} mil`;
};

/** The URL of a service's photo in Sanity, or null (no Cloudinary, not read yet, or no longer offered). */
export type PhotoOf = (serviceId: string) => string | null;
