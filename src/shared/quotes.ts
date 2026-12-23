/**
 * The Cotizador's data (docs/cotizador.md): service rates (Tarifas) and quotes. Both live on this computer only,
 * in rates.json and quotes.json in the app data folder (src/main/quotes.ts), never in Sanity.
 *
 * Only types and pure helpers here, so the window, the main process and `node --test` can all use them.
 */
import type { PriceSettings } from './quote-math';

/** A row of costs (Figma "Fila de costo"). */
export type CostConcept = {
  id: string;
  name: string;
  /** Second line: what it covers ("Por hora de cobertura"). */
  detail: string;
  quantity: number;
  /** "horas", "fotos"… */
  unit: string;
  unitValue: number;
  /**
   * The line the client reads in the PDF's "Qué incluye" ("Fotógrafa principal durante {n} horas"; `{n}` is the
   * quantity). Empty: the concept stays out of the PDF.
   */
  clientText?: string;
};

/** A rubro: "Equipo humano", "Postproducción"… */
export type CostGroup = {
  id: string;
  name: string;
  concepts: Array<CostConcept>;
  /** Its title in the PDF ("Antes de la boda"); empty: its own name. */
  clientName?: string;
};

/** What a new quote of a service starts with (Tarifas → "Valores por defecto"). */
export type ServiceDefaults = {
  contingencyPct: number;
  marginPct: number;
  depositPct: number;
  /** 0: no rounding. */
  roundingStep: number;
  validityDays: number;
};

/** A service and its template (Tarifas). */
export type ServiceRates = {
  id: string;
  name: string;
  /** The service of Sanity it comes from (see quote-services.ts), which also gives its photo: its category and key. */
  categoryId?: string;
  serviceKey?: string;
  /** On in Sanity: only these are used for new quotes and shown in Tarifas. */
  offered: boolean;
  groups: Array<CostGroup>;
  defaults: ServiceDefaults;
  /** The PDF's opening paragraph, copied to each new quote. */
  intro: string;
  /** The PDF's "Condiciones", one line each, copied to each new quote. */
  conditions: Array<string>;
};

export type Rates = { services: Array<ServiceRates> };

/** Vencido is never stored: it is an Enviado whose validity has passed (see `quoteStatus`). */
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'expired';
export type StoredStatus = Exclude<QuoteStatus, 'expired'>;

/** One person of the client. A company is one person with no last name ("Café Altura"). */
export type Person = { firstName: string; lastName: string };

export type QuoteClient = {
  people: Array<Person>;
  email: string;
  whatsapp: string;
  /** "Cómo llegaron". */
  source: string;
};

export type QuoteEvent = {
  /** Day of the event, `YYYY-MM-DD`. */
  date: string | null;
  place: string;
  coverageHours: number | null;
  guests: number | null;
  deliveryWeeks: number | null;
  moments: Array<string>;
};

export type QuotePricing = PriceSettings & { validityDays: number };

export type QuoteActivity = { at: string; text: string };

/** Step 5 · PDF's options (Figma 07), kept with each quote. */
export type PdfOptions = {
  theme: 'light' | 'dark';
  /** "Precio por concepto": each line of "Qué incluye" with its share of the price. */
  itemPrices: boolean;
  conditions: boolean;
  signature: boolean;
  /** Empty: the automatic name (`defaultFileName`). */
  fileName: string;
};

export const DEFAULT_PDF_OPTIONS: PdfOptions = {
  theme: 'light',
  itemPrices: false,
  conditions: true,
  signature: true,
  fileName: '',
};

/** How a quote's proposal last left: saved as a file, sent by email or opened in WhatsApp. */
export type SentVia = 'download' | 'email' | 'whatsapp';

/**
 * 12 · Datos del PDF: Lina's details in every PDF and the defaults of new quotes. Kept in settings.json; the Resend
 * key that sends the emails is a secret and lives apart (only whether it is saved reaches the window).
 */
export type StudioSettings = {
  /** "Nombre en el PDF": the signature. */
  name: string;
  /** Her email: in the PDF's footer, Reply-To of the emails and their hidden copy. */
  email: string;
  whatsapp: string;
  instagram: string;
  /** Tema por defecto of new quotes. */
  theme: PdfOptions['theme'];
  /** Where PDFs are saved: the save dialog opens there, and sent PDFs are saved there. Empty: the default folder. */
  folder: string;
  /** "Mensaje de WhatsApp": WhatsApp opens with the message written. */
  whatsappMessage: boolean;
};

export const DEFAULT_STUDIO: StudioSettings = {
  name: 'Lina María Nieto Gómez',
  email: 'contacto@linanieto.com',
  whatsapp: '',
  instagram: '@lix_marie',
  theme: 'light',
  folder: '',
  whatsappMessage: true,
};

/** What 12 · Datos del PDF shows: the settings, where PDFs go, the numbering and whether emails can be sent. */
export type StudioView = StudioSettings & {
  /** The folder actually used (the default one when `folder` is empty). */
  folderPath: string;
  /** This year and the next number (`2026`, 15 → 2026-015). */
  year: number;
  nextNumber: number;
  /** The lowest the next number can be (the last one used plus one). */
  minNumber: number;
  /** A Resend key is saved. */
  emailConnected: boolean;
};

/** A payment the client made ("Registrar un pago"). */
export type QuotePayment = { id: string; amount: number; /** `YYYY-MM-DD`. */ date: string; note: string };

export type Quote = {
  id: string;
  /** `2026-014`. */
  number: string;
  serviceId: string;
  /** The service's name when the quote was made (a service can be renamed or deleted later). */
  serviceName: string;
  client: QuoteClient;
  event: QuoteEvent;
  /** A copy of the template: later changes to Tarifas never touch it. */
  groups: Array<CostGroup>;
  pricing: QuotePricing;
  status: StoredStatus;
  createdAt: string;
  updatedAt: string;
  sentAt: string | null;
  acceptedAt: string | null;
  activity: Array<QuoteActivity>;
  /** The PDF's texts, copied from the service (Tarifas) when the quote is made. */
  intro: string;
  conditions: Array<string>;
  pdf: PdfOptions;
  /** Where its PDF was last saved, to open the folder. */
  pdfPath: string | null;
  payments: Array<QuotePayment>;
  /** How it was last sent (09 and the activity). */
  sentVia: SentVia | null;
  /** Where the email went or the WhatsApp number, for 09. */
  sentTo: string;
  /** "Recordarme hacer seguimiento": the day (`YYYY-MM-DD`) to remind Lina if it is still Enviado; null: off. */
  followUp: string | null;
  /** The reminder was shown. */
  followUpDone: boolean;
  /** The wizard step a draft was left on (1 Servicio … 5 PDF), to open it there again. */
  step?: number;
  /** The furthest step reached: steps before it show as done in the wizard's sidebar. */
  reached?: number;
};

/** A quote as the window gets it: its status with Vencido worked out. */
export type QuoteView = Omit<Quote, 'status'> & { status: QuoteStatus; expiresAt: string | null };

export const STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Borrador',
  sent: 'Enviado',
  accepted: 'Aceptado',
  expired: 'Vencido',
};

/** Options of Tarifas' "Valores por defecto" and of step 4 · Precio. */
export const CONTINGENCY_OPTIONS = [0, 3, 5, 8, 10, 15];
export const MARGIN_OPTIONS = [10, 15, 20, 25, 30, 35, 40, 50];
export const DEPOSIT_OPTIONS = [30, 50, 100];
export const ROUNDING_OPTIONS = [0, 50_000, 100_000, 500_000];
export const VALIDITY_OPTIONS = [15, 30, 60];

/** Step 4 · Precio's sliders: any whole percentage in these ranges (Tarifas only offers the options above). */
export const CONTINGENCY_MAX = 30;
export const MARGIN_MAX = 100;

/** Step 2 · Cliente y evento. */
export const SOURCE_OPTIONS = ['Instagram', 'Recomendación', 'linanieto.com', 'WhatsApp', 'Otro'];
export const DELIVERY_OPTIONS = [2, 4, 6, 8, 12];
/** "Momentos que se cubren" (only for weddings). */
export const WEDDING_MOMENTS = [
  'Preparativos',
  'Ceremonia',
  'Retratos de pareja',
  'Recepción',
  'Fiesta',
  'Día después',
];

/** A quote made from "En blanco": no service template. */
export const BLANK_SERVICE = { id: 'blank', name: 'Sin plantilla' };

/** The wizard's last step: 5 · PDF. */
export const LAST_STEP = 5;

/** Weddings speak of "la pareja" and "la boda", and have guests and moments. */
export const isWedding = (quote: Pick<Quote, 'serviceId' | 'serviceName'>) =>
  quote.serviceId === 'boda' || /\bbodas?\b/i.test(quote.serviceName);

/** What a quote takes from its service (or from none, "En blanco"): a copy of the concepts and the defaults. */
export const fromTemplate = (service: ServiceRates | null, defaults: ServiceDefaults) => ({
  serviceId: service?.id ?? BLANK_SERVICE.id,
  serviceName: service?.name ?? BLANK_SERVICE.name,
  groups: (service?.groups ?? []).map(group => ({
    ...group,
    id: crypto.randomUUID(),
    concepts: group.concepts.map(concept => ({ ...concept, id: crypto.randomUUID() })),
  })),
  pricing: pricingFromDefaults(service?.defaults ?? defaults),
  intro: service?.intro ?? '',
  conditions: [...(service?.conditions ?? [])],
});

/** Fills what quotes saved before a field existed are missing (stage 4 added the PDF's texts and payments). */
export const withQuoteDefaults = (quote: Quote): Quote => ({
  ...quote,
  intro: typeof quote.intro === 'string' ? quote.intro : '',
  conditions: Array.isArray(quote.conditions) ? quote.conditions : [],
  pdf: { ...DEFAULT_PDF_OPTIONS, ...quote.pdf },
  pdfPath: typeof quote.pdfPath === 'string' ? quote.pdfPath : null,
  payments: Array.isArray(quote.payments) ? quote.payments : [],
  sentVia: quote.sentVia ?? null,
  sentTo: typeof quote.sentTo === 'string' ? quote.sentTo : '',
  followUp: typeof quote.followUp === 'string' ? quote.followUp : null,
  followUpDone: quote.followUpDone === true,
});

/** Days between sending a proposal and the follow-up reminder. */
export const FOLLOW_UP_DAYS = 7;

/** `YYYY-MM-DD` of a moment plus some days, in this computer's time zone. */
export const dayAfter = (iso: string, days: number) => {
  const date = new Date(iso);

  date.setDate(date.getDate() + days);

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};

export const emptyClient = (): QuoteClient => ({
  people: [{ firstName: '', lastName: '' }],
  email: '',
  whatsapp: '',
  source: '',
});

export const emptyEvent = (): QuoteEvent => ({
  date: null,
  place: '',
  coverageHours: null,
  guests: null,
  deliveryWeeks: null,
  moments: [],
});

/** Whether step 2 can be left: the client needs at least one name. */
export const hasClientName = (client: QuoteClient) => client.people.some(person => person.firstName.trim());

const DAY = 24 * 60 * 60 * 1000;

/** When an Enviado stops being valid: its validity counts from the day it was sent. */
export const quoteExpiresAt = (quote: Pick<Quote, 'status' | 'sentAt' | 'pricing'>) =>
  quote.status === 'sent' && quote.sentAt
    ? new Date(new Date(quote.sentAt).getTime() + quote.pricing.validityDays * DAY).toISOString()
    : null;

/** Borrador and Aceptado as stored; an Enviado past its validity is Vencido. A draft never expires. */
export const quoteStatus = (quote: Pick<Quote, 'status' | 'sentAt' | 'pricing'>, now = new Date()): QuoteStatus => {
  const expiresAt = quoteExpiresAt(quote);

  return expiresAt && new Date(expiresAt).getTime() < now.getTime() ? 'expired' : quote.status;
};

export const quoteView = (quote: Quote, now = new Date()): QuoteView => ({
  ...quote,
  status: quoteStatus(quote, now),
  expiresAt: quoteExpiresAt(quote),
});

/** `2026-014`: the year and the number of the quote in that year. */
export const formatQuoteNumber = (year: number, count: number) => `${year}-${String(count).padStart(3, '0')}`;

/** Last number given out each year (`{ "2026": 14 }`), kept in quotes.json so a number is never given twice. */
export type QuoteCounters = Record<string, number>;

/** The number for a quote made in `year`, and the counters after giving it out. */
export const nextQuoteNumber = (counters: QuoteCounters, year: number) => {
  const count = (counters[String(year)] ?? 0) + 1;

  return { number: formatQuoteNumber(year, count), counters: { ...counters, [String(year)]: count } };
};

const fullName = ({ firstName, lastName }: Person) => [firstName, lastName].filter(Boolean).join(' ');

/** "Ana Gómez & Luis Pardo" (the list). */
export const clientName = ({ people }: Pick<QuoteClient, 'people'>) =>
  people.map(fullName).filter(Boolean).join(' & ') || 'Sin cliente';

/** "Ana & Luis" (the inspector); a company keeps its whole name. */
export const clientShortName = ({ people }: Pick<QuoteClient, 'people'>) =>
  (people.length > 1 ? people.map(p => p.firstName) : people.map(fullName)).filter(Boolean).join(' & ') ||
  'Sin cliente';

export const conceptCount = (groups: Array<CostGroup>) => groups.reduce((sum, group) => sum + group.concepts.length, 0);

export const pricingFromDefaults = (defaults: ServiceDefaults): QuotePricing => ({
  contingencyPct: defaults.contingencyPct,
  marginPct: defaults.marginPct,
  roundingStep: defaults.roundingStep,
  depositPct: defaults.depositPct,
  validityDays: defaults.validityDays,
  discount: 0,
  vat: false,
});
