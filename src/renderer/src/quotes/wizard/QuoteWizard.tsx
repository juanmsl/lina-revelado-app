import { Button } from 'polpo/components';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LuDownload } from 'react-icons/lu';

import { pdfFileName } from '../../../../shared/proposal';
import { formatMoney, groupTotal, quoteTotals } from '../../../../shared/quote-math';
import { DEFAULT_SERVICE_DEFAULTS } from '../../../../shared/quote-templates';
import {
  BLANK_SERVICE,
  LAST_STEP,
  clientShortName,
  conceptCount,
  fromTemplate,
  hasClientName,
  isWedding,
  type Quote,
  type QuoteView,
  type ServiceRates,
} from '../../../../shared/quotes';
import { api } from '../../api';
import { Dialog } from '../../components/Dialog';
import { EmailDialog } from '../EmailDialog';
import { formatEventDate, plural, savedAgo, type PhotoOf } from '../format';
import { Breadcrumb, PageTitle } from '../parts';

import { ClientInspector, ClientStep } from './ClientStep';
import { CostsInspector, CostsStep } from './CostsStep';
import { PdfInspector, PdfStep } from './PdfStep';
import { PriceInspector, PriceStep, priceFor } from './PriceStep';
import { ServiceInspector, ServiceStep } from './ServiceStep';
import { WizardSidebar, type StepItem } from './WizardSidebar';
import { ActionBar } from './parts';

import type { SavedPdf } from '../../../../shared/api';

/** How long the wizard waits after a change before saving the draft. */
const SAVE_DELAY = 500;

const TITLES: Record<number, [string, string]> = {
  1: ['Nuevo presupuesto', '¿qué vas a cotizar?'],
  2: ['Cliente y evento', '¿para quién y cuándo?'],
  3: ['Costos', '¿qué cuesta hacerla?'],
  4: ['Precio', '¿cuánto cobrar?'],
  5: ['PDF', 'revisa y envía'],
};

/** Drafts saved before the wizard remembered its step open at Precio. */
const OLD_DRAFT_STEP = 4;

const toQuote = ({ expiresAt: _expiresAt, status: _status, ...view }: QuoteView): Quote => ({
  ...view,
  status: 'draft',
});

const directCost = (quote: Quote) => quote.groups.reduce((sum, group) => sum + groupTotal(group), 0);

type Props = {
  /** Every service of Tarifas: new quotes use the offered ones. */
  services: Array<ServiceRates>;
  photoOf: PhotoOf;
  /** A draft to keep editing ("Seguir editando"), or null for a new quote. */
  initial: QuoteView | null;
  /** Back to the list, with the draft selected if there is one. */
  onExit: (quoteId: string | null) => void;
  /** "Editar la plantilla en Tarifas". */
  onRates: () => void;
  /** "Descargar PDF", "Enviar propuesta" or WhatsApp: the quote is Enviado now (09). */
  onSent: (saved: SavedPdf) => void;
  /** 08's "Ir a Datos del PDF" when the email is not connected. */
  onStudio: () => void;
};

/**
 * Making a quote (Figma 03–07): 1 Servicio, 2 Cliente y evento, 3 Costos, 4 Precio, 5 PDF. The draft is created,
 * with its number, when step 1 continues; from then on every change is saved a moment later, so leaving keeps it.
 * "Descargar PDF" saves the proposal where Lina chooses and the quote becomes Enviado.
 */
export const QuoteWizard = ({ services: all, photoOf, initial, onExit, onRates, onSent, onStudio }: Props) => {
  const [emailing, setEmailing] = useState(false);
  // A draft of a service no longer offered keeps its card.
  const services = all.filter(service => service.offered || service.id === initial?.serviceId);
  const [quote, setQuote] = useState<Quote | null>(() => (initial ? toQuote(initial) : null));
  const [step, setStep] = useState(() => (initial ? Math.min(initial.step ?? OLD_DRAFT_STEP, LAST_STEP) : 1));
  const [pick, setPick] = useState<string | null>(() => {
    if (initial) return initial.serviceId === BLANK_SERVICE.id ? null : initial.serviceId;

    return services[0]?.id ?? null;
  });
  const [savedAt, setSavedAt] = useState<string | null>(initial?.updatedAt ?? null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmService, setConfirmService] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const latest = useRef<Quote | null>(quote);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);

    timer.current = null;

    const draft = latest.current;

    if (!draft) return;

    try {
      const saved = await api.saveQuote(draft);

      setSavedAt(saved.updatedAt);
      setSaveError(null);
    } catch (error) {
      setSaveError(`No se pudo guardar: ${(error as Error).message}`);
    }
  }, []);

  // Leaving the wizard (or the app part) saves what is still waiting.
  useEffect(
    () => () => {
      if (timer.current) void flush();
    },
    [flush],
  );

  // "Guardado hace un momento" ages while the wizard is open.
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);

    return () => clearInterval(id);
  }, []);

  const update = (next: Quote) => {
    latest.current = next;
    setQuote(next);

    if (timer.current) clearTimeout(timer.current);

    timer.current = setTimeout(() => void flush(), SAVE_DELAY);
  };

  const goStep = (next: number) => {
    setStep(next);

    if (quote) update({ ...quote, step: next, reached: Math.max(quote.reached ?? 1, next) });
  };

  const leave = async () => {
    await flush();
    onExit(quote?.id ?? null);
  };

  const toRates = async () => {
    await flush();
    onRates();
  };

  const service = (id: string | null) => (id ? (services.find(s => s.id === id) ?? null) : null);

  /** Replaces the draft's concepts and prices with another service's template (asked first). */
  const applyService = () => {
    if (!quote) return;

    const chosen = service(pick);
    const next = { ...quote, ...fromTemplate(chosen, DEFAULT_SERVICE_DEFAULTS), step: 2 };

    setConfirmService(false);
    setStep(2);
    update(next);
  };

  const continueFromService = async () => {
    const currentPick = quote && (quote.serviceId === BLANK_SERVICE.id ? null : quote.serviceId);

    if (quote && pick !== currentPick) {
      setConfirmService(true);

      return;
    }

    if (quote) {
      goStep(2);

      return;
    }

    setBusy(true);

    try {
      const created = toQuote(await api.createQuote(pick));

      latest.current = created;
      setQuote(created);
      setSavedAt(created.updatedAt);
      setSaveError(null);
      setStep(2);
    } catch (error) {
      setSaveError(`No se pudo crear el borrador: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  /** "Descargar PDF": saves what is pending, then asks the main process where to save the proposal. */
  const download = async () => {
    if (!quote) return;

    setBusy(true);

    try {
      await flush();

      const saved = await api.saveQuotePdf(quote.id);

      if (saved) onSent(saved);
    } catch (error) {
      setSaveError(`No se pudo guardar el PDF: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  /** "WhatsApp": saves what is pending, then the main process saves the PDF and opens WhatsApp. */
  const whatsapp = async () => {
    if (!quote) return;

    setBusy(true);

    try {
      await flush();
      onSent(await api.whatsappQuote(quote.id));
    } catch (error) {
      setSaveError(`No se pudo abrir WhatsApp: ${(error as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const wedding = quote ? isWedding(quote) : false;
  const totals = quote ? quoteTotals(quote.groups, quote.pricing) : null;
  const named = quote ? hasClientName(quote.client) : false;
  const reached = quote ? Math.max(quote.reached ?? 1, step) : 1;

  const detailOf = (number: number) => {
    if (!quote) return '';

    if (number === 1) return quote.serviceName;

    if (number === 2) {
      return [clientShortName(quote.client), quote.event.date && formatEventDate(quote.event.date)]
        .filter(Boolean)
        .join(' · ');
    }

    if (number === 3) return `Costo ${formatMoney(directCost(quote))}`;

    if (number === 4) return formatMoney(totals?.price ?? 0);

    return 'Revisado';
  };

  const currentDetail: Record<number, string> = {
    1: 'Elige el tipo de sesión',
    2: wedding ? 'Datos de la pareja y la boda' : 'Datos del cliente y la sesión',
    3: 'Conceptos y valores',
    4: 'Margen, anticipo y validez',
    5: 'Revisa y envía',
  };

  const steps: Array<StepItem> = ['Servicio', 'Cliente y evento', 'Costos', 'Precio', 'PDF'].map((name, index) => {
    const number = index + 1;

    if (number === step) return { number, name, detail: currentDetail[number], state: 'current' };

    if (quote && number <= LAST_STEP && number <= reached) {
      return { number, name, detail: detailOf(number), state: 'done' };
    }

    return { number, name, detail: 'Pendiente', state: 'pending' };
  });

  const crumb = quote ? [named ? `${quote.serviceName} · ${clientShortName(quote.client)}` : quote.serviceName] : [];

  let body: ReactNode = null;
  let inspector: ReactNode = null;
  let bar: ReactNode = null;

  const back = (
    <Button color='primary' variant='text' size='small' onClick={() => goStep(step - 1)}>
      Atrás
    </Button>
  );

  if (step === 1 || !quote) {
    const chosen = service(pick);

    body = <ServiceStep services={services} photoOf={photoOf} pick={pick} setPick={setPick} />;
    inspector = (
      <ServiceInspector service={chosen} photo={chosen && photoOf(chosen.id)} onRates={() => void toRates()} />
    );
    bar = (
      <ActionBar
        title={chosen?.name ?? 'En blanco'}
        detail={
          chosen
            ? `${plural(chosen.groups.length, 'rubro', 'rubros')} · ${plural(conceptCount(chosen.groups), 'concepto', 'conceptos')}`
            : 'sin plantilla'
        }
      >
        <Button color='primary' variant='text' size='small' onClick={() => void leave()}>
          Cancelar
        </Button>
        <Button color='accent' variant='solid' size='small' disabled={busy} onClick={() => void continueFromService()}>
          Continuar
        </Button>
      </ActionBar>
    );
  } else if (step === 2) {
    body = <ClientStep quote={quote} onChange={patch => update({ ...quote, ...patch })} />;
    inspector = <ClientInspector quote={quote} photo={photoOf(quote.serviceId)} />;
    bar = (
      <ActionBar
        title={named ? clientShortName(quote.client) : 'Sin cliente'}
        detail={named ? `borrador guardado ${savedAt ? savedAgo(savedAt, now) : ''}` : 'escribe al menos un nombre'}
      >
        {back}
        <Button color='accent' variant='solid' size='small' disabled={!named} onClick={() => goStep(3)}>
          Continuar
        </Button>
      </ActionBar>
    );
  } else if (step === 3) {
    const setGroups = (groups: Quote['groups']) => update({ ...quote, groups });

    body = <CostsStep groups={quote.groups} onChange={setGroups} />;
    inspector = <CostsInspector groups={quote.groups} onChange={setGroups} />;
    bar = (
      <ActionBar
        title={plural(conceptCount(quote.groups), 'concepto', 'conceptos')}
        detail={`${plural(quote.groups.length, 'rubro', 'rubros')} · costo directo ${formatMoney(directCost(quote))}`}
      >
        {back}
        <Button color='accent' variant='solid' size='small' onClick={() => goStep(4)}>
          Continuar
        </Button>
      </ActionBar>
    );
  } else if (step === 4) {
    body = <PriceStep quote={quote} onChange={pricing => update({ ...quote, pricing })} />;
    inspector = <PriceInspector quote={quote} />;
    bar = (
      <ActionBar title={formatMoney(totals?.price ?? 0)} detail={`precio para ${priceFor(quote)}`}>
        {back}
        <Button color='accent' variant='solid' size='small' onClick={() => goStep(5)}>
          Ver el PDF
        </Button>
      </ActionBar>
    );
  } else {
    body = <PdfStep quote={quote} />;
    inspector = <PdfInspector quote={quote} onChange={pdf => update({ ...quote, pdf })} />;
    bar = (
      <ActionBar title={pdfFileName(quote)} detail='A4 · 1 página'>
        {back}
        <Button color='primary' variant='outlined' size='small' disabled={busy} onClick={() => void whatsapp()}>
          WhatsApp
        </Button>
        <Button color='primary' variant='outlined' size='small' disabled={busy} onClick={() => setEmailing(true)}>
          Enviar por correo
        </Button>
        <Button color='accent' variant='solid' size='small' disabled={busy} onClick={() => void download()}>
          <LuDownload /> {busy ? 'Guardando…' : 'Descargar PDF'}
        </Button>
      </ActionBar>
    );
  }

  const [title, voice] = TITLES[step];

  return (
    <>
      <WizardSidebar
        steps={steps}
        onStep={goStep}
        onBack={() => void leave()}
        number={quote?.number ?? null}
        saved={savedAt ? `Guardado ${savedAgo(savedAt, now)}.` : 'Guardado.'}
        saveError={saveError}
      />
      <main className='flex min-w-0 flex-1 flex-col gap-[1.125rem] px-8 pt-[1.625rem] pb-5'>
        <Breadcrumb items={['Presupuestos', 'Nuevo', ...crumb]} />
        <PageTitle title={title} voice={voice} />
        <div className='-mx-8 min-h-0 flex-1 overflow-y-auto px-8'>{body}</div>
        {bar}
      </main>
      <aside
        aria-label='Resumen del presupuesto'
        className='flex w-85 shrink-0 flex-col gap-4 overflow-y-auto border-l border-border bg-background-paper px-5 pt-4 pb-5'
      >
        {inspector}
      </aside>
      <Dialog
        id='quote-change-service'
        title='¿Cambiar de servicio?'
        voice={`a ${service(pick)?.name.toLocaleLowerCase('es') ?? 'en blanco'}`}
        isOpen={confirmService}
        onClose={() => setConfirmService(false)}
        actions={
          <>
            <Button color='primary' variant='text' size='small' onClick={() => setConfirmService(false)}>
              Cancelar
            </Button>
            <Button color='accent' variant='solid' size='small' onClick={applyService}>
              Cambiar servicio
            </Button>
          </>
        }
      >
        <p className='t-body text-ash'>
          Se cargan los conceptos y los valores por defecto de {service(pick)?.name ?? 'una plantilla en blanco'}. Los
          costos y el precio que ajustaste en este borrador se pierden; el cliente y el evento se quedan.
        </p>
      </Dialog>
      <EmailDialog
        quote={emailing ? quote : null}
        onClose={() => setEmailing(false)}
        beforeSend={flush}
        onSent={saved => {
          setEmailing(false);
          onSent(saved);
        }}
        onStudio={() => {
          setEmailing(false);
          void flush().then(onStudio);
        }}
      />
    </>
  );
};
