import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { app } from 'electron';

import { formatMoney } from '../shared/quote-math';
import { syncServices, withTemplates, type ServiceCategory } from '../shared/quote-services';
import { DEFAULT_SERVICE_DEFAULTS, DEFAULT_SERVICES } from '../shared/quote-templates';
import {
  BLANK_SERVICE,
  CONTINGENCY_MAX,
  DEFAULT_PDF_OPTIONS,
  CONTINGENCY_OPTIONS,
  DEPOSIT_OPTIONS,
  FOLLOW_UP_DAYS,
  LAST_STEP,
  MARGIN_MAX,
  MARGIN_OPTIONS,
  ROUNDING_OPTIONS,
  VALIDITY_OPTIONS,
  dayAfter,
  emptyClient,
  emptyEvent,
  formatQuoteNumber,
  fromTemplate,
  nextQuoteNumber,
  quoteView,
  withQuoteDefaults,
  type CostGroup,
  type PdfOptions,
  type Quote,
  type QuoteClient,
  type QuoteEvent,
  type QuotePayment,
  type QuotePricing,
  type QuoteCounters,
  type QuoteView,
  type Rates,
  type SentVia,
  type ServiceDefaults,
  type ServiceRates,
} from '../shared/quotes';

import { readStudio } from './settings';

/**
 * The Cotizador's data, on this computer only (docs/cotizador.md → Storage), in the app data folder
 * (~/Library/Application Support/lina-revelado-app):
 *
 * - rates.json: the services and their templates (Tarifas), written from DEFAULT_SERVICES the first time. Which
 *   ones are offered, their names and their order follow Sanity (`syncRates`), and stay for when it cannot be read.
 * - quotes.json: the quotes and the yearly counters of their numbers (`counters`), so a number is never given
 *   twice, even after a quote is deleted.
 *
 * Quotes are private business data: they never go to Sanity.
 */

type QuotesFile = { counters: QuoteCounters; quotes: Array<Quote> };

const dir = () => app.getPath('userData');
const ratesFile = () => join(dir(), 'rates.json');
const quotesFile = () => join(dir(), 'quotes.json');

const readJson = async <T>(file: string): Promise<T | null> => {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as T;
  } catch {
    return null;
  }
};

/** Writes a whole file at once (a copy, then a rename), so a crash never leaves half a file. */
const writeJson = async (file: string, data: unknown) => {
  await mkdir(dir(), { recursive: true });
  await writeFile(`${file}.tmp`, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  await rename(`${file}.tmp`, file);
};

const text = (value: unknown, max = 200) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

const amount = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), 1e12) : 0;

/** A known option, or the default when the value is not one of them. */
const option = (value: unknown, options: Array<number>, fallback: number) =>
  typeof value === 'number' && options.includes(value) ? value : fallback;

const cleanDefaults = (defaults: Partial<ServiceDefaults> | undefined): ServiceDefaults => ({
  contingencyPct: option(defaults?.contingencyPct, CONTINGENCY_OPTIONS, 5),
  marginPct: option(defaults?.marginPct, MARGIN_OPTIONS, 30),
  depositPct: option(defaults?.depositPct, DEPOSIT_OPTIONS, 50),
  roundingStep: option(defaults?.roundingStep, ROUNDING_OPTIONS, 100_000),
  validityDays: option(defaults?.validityDays, VALIDITY_OPTIONS, 30),
});

const cleanGroups = (groups: Array<CostGroup> | undefined): Array<CostGroup> =>
  (Array.isArray(groups) ? groups : []).map(group => ({
    id: text(group.id, 80) || crypto.randomUUID(),
    name: text(group.name) || 'Rubro',
    clientName: text(group.clientName),
    concepts: (Array.isArray(group.concepts) ? group.concepts : []).map(concept => ({
      id: text(concept.id, 80) || crypto.randomUUID(),
      name: text(concept.name) || 'Concepto',
      detail: text(concept.detail),
      quantity: amount(concept.quantity),
      unit: text(concept.unit, 40),
      unitValue: amount(concept.unitValue),
      clientText: text(concept.clientText),
    })),
  }));

const cleanConditions = (conditions: unknown) =>
  (Array.isArray(conditions) ? conditions : [])
    .map(line => text(line, 300))
    .filter(Boolean)
    .slice(0, 12);

const cleanService = (service: ServiceRates): ServiceRates => ({
  id: text(service.id, 80),
  name: text(service.name, 60),
  ...(service.categoryId ? { categoryId: text(service.categoryId, 200) } : {}),
  ...(service.serviceKey ? { serviceKey: text(service.serviceKey, 80) } : {}),
  offered: service.offered !== false,
  groups: cleanGroups(service.groups),
  defaults: cleanDefaults(service.defaults),
  intro: text(service.intro, 1200),
  conditions: cleanConditions(service.conditions),
});

/**
 * Fills, from the built-in service with the same id, what a service saved before stage 4 is missing: the PDF's
 * introduction and conditions and the texts for the client of its rubros and concepts. Values Lina already wrote
 * (even empty ones) stay.
 */
const withPdfTexts = (service: ServiceRates): ServiceRates => {
  const builtIn = DEFAULT_SERVICES.find(s => s.id === service.id);
  const groups = Array.isArray(service.groups) ? service.groups : [];
  const fromBuiltIn = new Map<string, string | undefined>(
    builtIn?.groups.flatMap(g => [
      [g.id, g.clientName] as const,
      ...g.concepts.map(c => [c.id, c.clientText] as const),
    ]),
  );

  return {
    ...service,
    intro: service.intro ?? builtIn?.intro ?? '',
    conditions: service.conditions ?? builtIn?.conditions ?? [],
    groups: groups.map(group => ({
      ...group,
      clientName: group.clientName ?? fromBuiltIn.get(group.id) ?? '',
      concepts: (Array.isArray(group.concepts) ? group.concepts : []).map(concept => ({
        ...concept,
        clientText: concept.clientText ?? fromBuiltIn.get(concept.id) ?? '',
      })),
    })),
  };
};

let ratesQueue: Promise<unknown> = Promise.resolve();

/** One at a time: reading the library syncs rates.json while the Cotizador may be reading or saving it. */
const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
  const turn = ratesQueue.then(work);

  ratesQueue = turn.catch(() => undefined);

  return turn;
};

const readRates = async (): Promise<Rates> => {
  const stored = await readJson<Rates>(ratesFile());

  if (stored && Array.isArray(stored.services)) {
    return { services: stored.services.map(service => cleanService(withPdfTexts(service))) };
  }

  const rates = { services: DEFAULT_SERVICES };

  await writeJson(ratesFile(), rates);

  return rates;
};

/** Tarifas. Written from the built-in services the first time it is read. */
export const getRates = () => inTurn(readRates);

/** Takes the services offered in Sanity, each time the library is read. */
export const syncRates = (categories: Array<ServiceCategory>) =>
  inTurn(async () => {
    const { services } = await readRates();
    const next = syncServices(services, categories);

    if (JSON.stringify(next) !== JSON.stringify(services)) await writeJson(ratesFile(), { services: next });
  });

const readQuotesFile = async (): Promise<QuotesFile> => {
  const stored = await readJson<Partial<QuotesFile>>(quotesFile());

  return {
    counters: stored?.counters && typeof stored.counters === 'object' ? stored.counters : {},
    quotes: Array.isArray(stored?.quotes) ? stored.quotes.map(withQuoteDefaults) : [],
  };
};

/** Every quote, most recently changed first, with Vencido worked out for today. */
export const getQuotes = async (): Promise<Array<QuoteView>> => {
  const { quotes } = await readQuotesFile();
  const now = new Date();

  return quotes.map(quote => quoteView(quote, now)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
};

/**
 * Saves the templates edited in Tarifas ("Guardar cambios"): the services themselves come from Sanity. Existing
 * quotes keep their own copy of the concepts and values, so nothing here changes them.
 */
export const saveRates = (rates: Rates): Promise<Rates> =>
  inTurn(async () => {
    const edited = Array.isArray(rates?.services) ? rates.services : [];
    const saved = { services: withTemplates((await readRates()).services, edited).map(cleanService) };

    await writeJson(ratesFile(), saved);

    return saved;
  });

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A whole number in a range, or null when empty. */
const count = (value: unknown, max: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(Math.max(Math.round(value), 0), max) : null;

const percent = (value: unknown, max: number, fallback: number) => count(value, max) ?? fallback;

const cleanClient = (client: Partial<QuoteClient> | undefined): QuoteClient => {
  const people = (Array.isArray(client?.people) ? client.people : [])
    .slice(0, 6)
    .map(person => ({ firstName: text(person?.firstName, 80), lastName: text(person?.lastName, 80) }));

  return {
    people: people.length ? people : emptyClient().people,
    email: text(client?.email, 200),
    whatsapp: text(client?.whatsapp, 40),
    source: text(client?.source, 60),
  };
};

const cleanEvent = (event: Partial<QuoteEvent> | undefined): QuoteEvent => ({
  date: typeof event?.date === 'string' && DATE.test(event.date) ? event.date : null,
  place: text(event?.place),
  coverageHours: count(event?.coverageHours, 48),
  guests: count(event?.guests, 5000),
  deliveryWeeks: count(event?.deliveryWeeks, 52),
  moments: (Array.isArray(event?.moments) ? event.moments : []).map(moment => text(moment, 60)).filter(Boolean),
});

const cleanPricing = (pricing: Partial<QuotePricing> | undefined): QuotePricing => ({
  contingencyPct: percent(pricing?.contingencyPct, CONTINGENCY_MAX, 5),
  marginPct: percent(pricing?.marginPct, MARGIN_MAX, 30),
  depositPct: option(pricing?.depositPct, DEPOSIT_OPTIONS, 50),
  roundingStep: option(pricing?.roundingStep, ROUNDING_OPTIONS, 100_000),
  validityDays: option(pricing?.validityDays, VALIDITY_OPTIONS, 30),
  discount: amount(pricing?.discount),
  vat: pricing?.vat === true,
});

const cleanPdf = (pdf: Partial<PdfOptions> | undefined): PdfOptions => ({
  theme: pdf?.theme === 'dark' ? 'dark' : 'light',
  itemPrices: pdf?.itemPrices === true,
  conditions: pdf?.conditions ?? DEFAULT_PDF_OPTIONS.conditions,
  signature: pdf?.signature ?? DEFAULT_PDF_OPTIONS.signature,
  fileName: text(pdf?.fileName, 120),
});

const step = (value: unknown, fallback: number) => count(value, LAST_STEP) || fallback;

/** A quote that has not left yet: how it was sent and its reminder. */
const NOT_SENT = { sentVia: null, sentTo: '', followUp: null, followUpDone: false } as const;

/**
 * Starts a quote from a service's template, or blank (`serviceId` null, "En blanco"). It takes its number now
 * (step 1's "Continuar"), from the counter of the current year, and is saved as a Borrador.
 */
export const createQuote = async (serviceId: string | null): Promise<QuoteView> => {
  const { services } = await getRates();
  const service = serviceId ? services.find(s => s.id === serviceId) : null;

  if (serviceId && !service?.offered) throw new Error('Ese servicio ya no se ofrece en el portafolio.');

  const file = await readQuotesFile();
  const now = new Date();
  const { number, counters } = nextQuoteNumber(file.counters, now.getFullYear());
  const at = now.toISOString();
  const quote: Quote = {
    id: crypto.randomUUID(),
    number,
    ...fromTemplate(service ?? null, DEFAULT_SERVICE_DEFAULTS),
    client: emptyClient(),
    event: emptyEvent(),
    status: 'draft',
    createdAt: at,
    updatedAt: at,
    sentAt: null,
    acceptedAt: null,
    activity: [{ at, text: service ? `Creado con la plantilla ${service.name}` : 'Creado en blanco' }],
    pdf: { ...DEFAULT_PDF_OPTIONS, theme: (await readStudio()).theme },
    pdfPath: null,
    payments: [],
    ...NOT_SENT,
    step: 2,
    reached: 2,
  };

  await writeJson(quotesFile(), { counters, quotes: [...file.quotes, quote] });

  return quoteView(quote, now);
};

/**
 * Saves a draft as the wizard edits it (every change, a moment later). Its number, status, dates and activity stay
 * as stored; changing its service notes it in the activity. Only drafts can be edited ("Editar" reopens a sent one).
 */
export const saveQuote = async (quote: Quote): Promise<QuoteView> => {
  const file = await readQuotesFile();
  const index = file.quotes.findIndex(q => q.id === quote?.id);

  if (index < 0) throw new Error('Ese presupuesto ya no existe.');

  const stored = file.quotes[index];

  if (stored.status !== 'draft') throw new Error(`El ${stored.number} ya no es un borrador.`);

  const at = new Date().toISOString();
  const serviceId = text(quote.serviceId, 80) || BLANK_SERVICE.id;
  const serviceName = text(quote.serviceName, 60) || BLANK_SERVICE.name;
  const changedService = serviceId !== stored.serviceId;
  const saved: Quote = {
    ...stored,
    serviceId,
    serviceName,
    client: cleanClient(quote.client),
    event: cleanEvent(quote.event),
    groups: cleanGroups(quote.groups),
    pricing: cleanPricing(quote.pricing),
    intro: text(quote.intro, 1200),
    conditions: cleanConditions(quote.conditions),
    pdf: cleanPdf(quote.pdf),
    step: step(quote.step, stored.step ?? 1),
    reached: Math.max(step(quote.reached, 1), step(quote.step, 1), stored.reached ?? 1),
    updatedAt: at,
    activity: changedService
      ? [
          ...stored.activity,
          {
            at,
            text: serviceId === BLANK_SERVICE.id ? 'Cambió a en blanco' : `Cambió a la plantilla ${serviceName}`,
          },
        ]
      : stored.activity,
  };

  await writeJson(quotesFile(), { ...file, quotes: file.quotes.map((q, i) => (i === index ? saved : q)) });

  return quoteView(saved);
};

/** Deletes a draft ("Eliminar borrador"). Its number is not given out again. */
export const deleteQuote = async (id: string) => {
  const file = await readQuotesFile();
  const stored = file.quotes.find(q => q.id === id);

  if (!stored) return;

  if (stored.status !== 'draft') throw new Error(`El ${stored.number} no es un borrador: no se puede eliminar.`);

  await writeJson(quotesFile(), { ...file, quotes: file.quotes.filter(q => q.id !== id) });
};

/** Reads one quote, changes it with `change` and saves it, noting the time. */
const updateQuote = async (id: string, change: (quote: Quote, at: string) => Quote): Promise<QuoteView> => {
  const file = await readQuotesFile();
  const index = file.quotes.findIndex(q => q.id === id);

  if (index < 0) throw new Error('Ese presupuesto ya no existe.');

  const at = new Date().toISOString();
  const saved = { ...change(file.quotes[index], at), updatedAt: at };

  await writeJson(quotesFile(), { ...file, quotes: file.quotes.map((q, i) => (i === index ? saved : q)) });

  return quoteView(saved);
};

/** One quote as stored, for the PDF. */
export const getQuote = async (id: string): Promise<Quote> => {
  const quote = (await readQuotesFile()).quotes.find(q => q.id === id);

  if (!quote) throw new Error('Ese presupuesto ya no existe.');

  return quote;
};

const SENT_TEXT: Record<SentVia, (to: string, again: boolean) => string> = {
  download: (_, again) => (again ? 'PDF descargado de nuevo' : 'PDF descargado'),
  email: (to, again) => `${again ? 'Reenviado' : 'Enviado'} por correo a ${to}`,
  whatsapp: (to, again) => `${again ? 'Reenviado' : 'Enviado'} por WhatsApp${to ? ` a ${to}` : ''}`,
};

/**
 * Notes that the quote's PDF was saved at `path` and how it left (downloaded, emailed, opened in WhatsApp). A draft
 * becomes Enviado then: its validity counts from today and the follow-up reminder is set a week later. A quote
 * already sent keeps its date and its reminder.
 */
export const markProposalSent = (id: string, path: string, via: SentVia, to = '') =>
  updateQuote(id, (quote, at) => {
    const first = quote.status === 'draft';

    return {
      ...quote,
      pdfPath: path,
      sentVia: via,
      sentTo: to,
      ...(first
        ? {
            status: 'sent' as const,
            sentAt: at,
            step: LAST_STEP,
            reached: LAST_STEP,
            followUp: dayAfter(at, FOLLOW_UP_DAYS),
            followUpDone: false,
          }
        : {}),
      activity: [...quote.activity, { at, text: SENT_TEXT[via](to, !first) }],
    };
  });

/** "Recordarme hacer seguimiento": on (a week after it was sent, or tomorrow if that passed) or off. */
export const setFollowUp = (id: string, on: boolean) =>
  updateQuote(id, (quote, at) => {
    if (quote.status === 'draft') throw new Error('Un borrador todavía no se ha enviado.');

    const due = dayAfter(quote.sentAt ?? at, FOLLOW_UP_DAYS);
    const tomorrow = dayAfter(at, 1);

    // A week after sending, or tomorrow when that day has already passed.
    return { ...quote, followUp: on ? (due < tomorrow ? tomorrow : due) : null, followUpDone: false };
  });

const today = () => dayAfter(new Date().toISOString(), 0);

/** Quotes still Enviado whose follow-up day has come and was not shown yet. */
export const dueFollowUps = async (): Promise<Array<QuoteView>> => {
  const now = new Date();
  const day = today();

  return (await readQuotesFile()).quotes
    .map(quote => quoteView(quote, now))
    .filter(quote => quote.status === 'sent' && quote.followUp && !quote.followUpDone && quote.followUp <= day);
};

/** The reminder was shown: noted in the activity, never shown again. */
export const markFollowUpDone = (id: string) =>
  updateQuote(id, (quote, at) => ({
    ...quote,
    followUpDone: true,
    activity: [...quote.activity, { at, text: 'Recordatorio de seguimiento' }],
  }));

/** The next quote number this year, and the lowest it may be set to (12 · Datos del PDF → Numeración). */
export const numbering = async (now = new Date()) => {
  const { counters } = await readQuotesFile();
  const year = now.getFullYear();
  const last = counters[String(year)] ?? 0;

  return { year, nextNumber: last + 1, minNumber: last + 1 };
};

/** Numeración: the next quote of this year takes `next`. Only forward: the numbers skipped are never given out. */
export const setNextNumber = async (next: number) => {
  const file = await readQuotesFile();
  const year = String(new Date().getFullYear());
  const last = file.counters[year] ?? 0;
  const value = Math.floor(Number(next));

  if (!Number.isFinite(value) || value > 999) throw new Error('El número tiene que estar entre 1 y 999.');

  if (value <= last)
    throw new Error(
      `Los números hasta el ${formatQuoteNumber(Number(year), last)} ya se usaron o se saltaron: sigue desde el ${last + 1}.`,
    );

  await writeJson(quotesFile(), { ...file, counters: { ...file.counters, [year]: value - 1 } });
};

/** "Marcar aceptado" (an Enviado, also a Vencido) and its undo, "Volver a enviado". */
export const setQuoteAccepted = (id: string, accepted: boolean) =>
  updateQuote(id, (quote, at) => {
    if (accepted && quote.status !== 'sent') throw new Error(`El ${quote.number} no está enviado.`);

    if (!accepted && quote.status !== 'accepted') throw new Error(`El ${quote.number} no está aceptado.`);

    return {
      ...quote,
      status: accepted ? 'accepted' : 'sent',
      acceptedAt: accepted ? at : null,
      activity: [...quote.activity, { at, text: accepted ? 'Marcado como aceptado' : 'Volvió a enviado' }],
    };
  });

/** "Editar" a quote already sent or accepted: it goes back to Borrador, with its number, on step 5 · PDF. */
export const reopenQuote = (id: string) =>
  updateQuote(id, (quote, at) => {
    if (quote.status === 'draft') return quote;

    return {
      ...quote,
      status: 'draft',
      sentAt: null,
      acceptedAt: null,
      followUp: null,
      followUpDone: false,
      step: LAST_STEP,
      reached: LAST_STEP,
      activity: [...quote.activity, { at, text: 'Volvió a borrador' }],
    };
  });

/** "Duplicar": a new draft with a new number and the same client, event, costs, price and PDF texts. */
export const duplicateQuote = async (id: string): Promise<QuoteView> => {
  const file = await readQuotesFile();
  const source = file.quotes.find(q => q.id === id);

  if (!source) throw new Error('Ese presupuesto ya no existe.');

  const now = new Date();
  const { number, counters } = nextQuoteNumber(file.counters, now.getFullYear());
  const at = now.toISOString();
  const quote: Quote = {
    ...source,
    id: crypto.randomUUID(),
    number,
    groups: source.groups.map(group => ({
      ...group,
      id: crypto.randomUUID(),
      concepts: group.concepts.map(concept => ({ ...concept, id: crypto.randomUUID() })),
    })),
    pdf: { ...source.pdf, fileName: '' },
    status: 'draft',
    createdAt: at,
    updatedAt: at,
    sentAt: null,
    acceptedAt: null,
    pdfPath: null,
    payments: [],
    ...NOT_SENT,
    activity: [{ at, text: `Duplicado de ${source.number}` }],
    step: 2,
    reached: LAST_STEP,
  };

  await writeJson(quotesFile(), { counters, quotes: [...file.quotes, quote] });

  return quoteView(quote, now);
};

/** "Registrar un pago" on a quote that was sent. */
export const addPayment = (id: string, payment: Omit<QuotePayment, 'id'>) =>
  updateQuote(id, (quote, at) => {
    if (quote.status === 'draft') throw new Error('Un borrador todavía no recibe pagos.');

    const value = amount(payment?.amount);

    if (!value) throw new Error('Escribe el valor del pago.');

    const date = typeof payment?.date === 'string' && DATE.test(payment.date) ? payment.date : at.slice(0, 10);
    const note = text(payment?.note, 200);

    return {
      ...quote,
      payments: [...quote.payments, { id: crypto.randomUUID(), amount: value, date, note }],
      activity: [
        ...quote.activity,
        { at, text: `Pago de ${formatMoney(value)} registrado${note ? ` (${note})` : ''}` },
      ],
    };
  });

/** Deletes a payment registered by mistake. */
export const deletePayment = (id: string, paymentId: string) =>
  updateQuote(id, (quote, at) => {
    const payment = quote.payments.find(p => p.id === paymentId);

    if (!payment) throw new Error('Ese pago ya no existe.');

    return {
      ...quote,
      payments: quote.payments.filter(p => p.id !== paymentId),
      activity: [...quote.activity, { at, text: `Pago de ${formatMoney(payment.amount)} borrado` }],
    };
  });
