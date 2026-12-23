import { Button, Typography } from 'polpo/components';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LuPlus } from 'react-icons/lu';

import { quoteTotals } from '../../../shared/quote-math';
import { byName, linkOf, withTemplates } from '../../../shared/quote-services';
import { clientName, type QuotePayment, type QuoteView, type Rates, type ServiceRates } from '../../../shared/quotes';
import { api } from '../api';
import { Dialog } from '../components/Dialog';
import { QuoteIcon } from '../components/rail/QuoteIcon';

import { EmailDialog } from './EmailDialog';
import { QuoteDetail } from './QuoteDetail';
import { QuoteInspector } from './QuoteInspector';
import { QuoteList, type QuoteRow, type QuoteSort, type StatusFilter } from './QuoteList';
import { QuotesSidebar, type QuotesPlace } from './QuotesSidebar';
import { RatesPage } from './RatesPage';
import { SentPage } from './SentPage';
import { DeleteServiceDialog, ServiceDialog, type SanityService } from './ServiceDialog';
import { StudioPage } from './StudioPage';
import { type PhotoOf } from './format';
import { QuoteWizard } from './wizard/QuoteWizard';

import type { EditTarget, Library, SavedPdf } from '../../../shared/api';

/** What the title bar needs to know: its search only works on the list. */
export type QuotesMode = 'loading' | 'empty' | 'list' | 'rates' | 'studio' | 'wizard' | 'sent' | 'detail';

const STATUS_CRUMB: Record<StatusFilter, string> = {
  all: 'Todos',
  draft: 'Borradores',
  sent: 'Enviados',
  accepted: 'Aceptados',
  expired: 'Vencidos',
};

const eventTime = (quote: QuoteView) => (quote.event.date ? new Date(quote.event.date).getTime() : Infinity);

const SORTERS: Record<QuoteSort, (a: QuoteRow, b: QuoteRow) => number> = {
  recent: (a, b) => b.quote.updatedAt.localeCompare(a.quote.updatedAt),
  event: (a, b) => eventTime(a.quote) - eventTime(b.quote),
  total: (a, b) => b.price - a.price,
};

const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');

/** Figma 02 · Presupuestos — primera vez. */
const FirstTime = ({ onRates, onNew }: { onRates: () => void; onNew: () => void }) => (
  <main className='flex min-w-0 flex-1 flex-col items-center justify-center px-8 pt-[1.625rem] pb-5'>
    <div className='flex flex-col items-center gap-3 text-center'>
      <div className='flex size-14 items-center justify-center rounded-[0.875rem] border border-border bg-raised text-gold'>
        <QuoteIcon className='size-4' />
      </div>
      <div className='flex flex-col items-center pt-2'>
        <Typography
          variant='header1'
          noPadding
          className='font-title tracking-[-0.02em]'
          style={{ fontSize: '2.25rem' }}
        >
          Todavía no hay presupuestos
        </Typography>
        <Typography variant='header3' noPadding className='font-serif text-gold italic' style={{ fontSize: '2rem' }}>
          empieza por el tipo de sesión
        </Typography>
      </div>
      <p className='w-[28.75rem] t-body text-ash' style={{ fontSize: '0.875rem' }}>
        Cada servicio trae sus conceptos y tarifas de base. Ajustas lo que cambie para ese cliente y al final descargas
        o envías el PDF.
      </p>
      <div className='flex gap-2.5 pt-3'>
        <Button color='primary' variant='outlined' size='small' onClick={onRates}>
          Revisar mis tarifas
        </Button>
        <Button color='accent' variant='solid' size='small' onClick={onNew}>
          <LuPlus /> Crear el primer presupuesto
        </Button>
      </div>
    </div>
  </main>
);

type Props = {
  /** Cotizar is the part on screen: its data is read again each time it comes back. */
  active: boolean;
  /** Fotos' library: each reading updates the services, and it has their photos. */
  library: Library | null;
  /** Saves in Sanity and updates the library: the services live there. */
  onSave: (target: EditTarget) => Promise<void>;
  /** The title bar's search ("Buscar por cliente o número…"). */
  search: string;
  onMode: (mode: QuotesMode) => void;
  /** Goes up by one on each "Nuevo presupuesto" or ⌘N: opens the wizard on a new quote. */
  newRequest: number;
  /** A follow-up notification was clicked: open that quote (10). */
  openRequest: { id: string; at: number } | null;
};

/**
 * Cotizar (the Cotizador, docs/cotizador.md): the list of quotes (01) or its first-time state (02), and Tarifas
 * (11). Quotes and rates live in quotes.json and rates.json on this computer (src/main/quotes.ts).
 */
export const QuotesApp = ({ active, library, onSave, search, onMode, newRequest, openRequest }: Props) => {
  const [quotes, setQuotes] = useState<Array<QuoteView> | null>(null);
  const [rates, setRates] = useState<Rates | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [place, setPlace] = useState<QuotesPlace>({
    kind: 'list',
    status: 'all',
    serviceId: null,
  });
  const [sort, setSort] = useState<QuoteSort>('recent');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Tarifas: a draft of every service, saved with "Guardar cambios".
  const [draft, setDraft] = useState<Array<ServiceRates> | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pending, setPending] = useState<QuotesPlace | null>(null);
  const [deleting, setDeleting] = useState<QuoteView | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [reopening, setReopening] = useState<QuoteView | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [studioDirty, setStudioDirty] = useState(false);
  const [leavingStudio, setLeavingStudio] = useState<QuotesPlace | null>(null);
  // "Nuevo servicio" (`target` null) or "Editar servicio", and "Eliminar servicio".
  const [editingService, setEditingService] = useState<{
    target: SanityService | null;
    name?: string;
  } | null>(null);
  const [deletingService, setDeletingService] = useState<{
    target: SanityService;
    id: string;
  } | null>(null);
  const [emailing, setEmailing] = useState<QuoteView | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextQuotes, nextRates] = await Promise.all([api.getQuotes(), api.getRates()]);

      setQuotes(nextQuotes);
      setRates(nextRates);
      setLoadError(null);
    } catch (error) {
      setLoadError((error as Error).message);
    }
  }, []);

  // Also after the library is read: the services follow Sanity.
  useEffect(() => {
    if (active) void load();
  }, [active, load, library?.loadedAt]);

  // A reminder was noted in the main process: its activity changed.
  useEffect(() => api.onQuotesChanged(() => void load()), [load]);

  const services = useMemo(() => byName(rates?.services ?? []), [rates]);
  const offered = useMemo(() => services.filter(service => service.offered), [services]);
  // Only the templates are edited here: names and order may change under the draft.
  const edited = useMemo(() => draft && withTemplates(offered, draft), [draft, offered]);
  const dirty = edited !== null && JSON.stringify(edited) !== JSON.stringify(offered);

  /** A service as it is in Sanity, or null (it was deleted, or Sanity was not read yet). */
  const sanityOf = (id: string): SanityService | null => {
    const template = services.find(s => s.id === id);

    if (!template?.categoryId) return null;

    return (
      library?.categories
        .flatMap(category => category.services.map(service => ({ category, service })))
        .find(
          s =>
            linkOf({
              categoryId: s.category._id,
              serviceKey: s.service.key,
            }) === linkOf(template),
        ) ?? null
    );
  };

  const photoOf: PhotoOf = id => {
    const photoId = sanityOf(id)?.service.photoId;

    return library?.photos.find(photo => photo._id === photoId)?.previewUrl ?? null;
  };

  /** One with quotes that is no longer in Sanity is made again, with its name. */
  const editService = (id: string) => {
    const target = sanityOf(id);

    setEditingService({
      target,
      name: target ? undefined : services.find(s => s.id === id)?.name,
    });
  };

  const rows = useMemo<Array<QuoteRow>>(
    () =>
      (quotes ?? []).map(quote => ({
        quote,
        price: quoteTotals(quote.groups, quote.pricing).price,
      })),
    [quotes],
  );

  const list = place.kind === 'list' ? place : null;
  const scope = useMemo(
    () => (list?.serviceId ? rows.filter(row => row.quote.serviceId === list.serviceId) : rows),
    [rows, list?.serviceId],
  );
  const shown = useMemo(() => {
    const query = normalize(search.trim());
    const status = list?.status ?? 'all';

    return scope
      .filter(row => status === 'all' || row.quote.status === status)
      .filter(
        row =>
          !query ||
          normalize(clientName(row.quote.client)).includes(query) ||
          row.quote.number.includes(query) ||
          normalize(row.quote.serviceName).includes(query),
      )
      .sort(SORTERS[sort]);
  }, [scope, list?.status, search, sort]);

  const selected = shown.find(row => row.quote.id === selectedId)?.quote ?? shown[0]?.quote ?? null;

  let mode: QuotesMode = 'loading';

  if (quotes && rates) {
    if (place.kind === 'list') mode = quotes.length ? 'list' : 'empty';
    else mode = place.kind;
  }

  useEffect(() => onMode(mode), [mode, onMode]);

  /** Goes to another part of the Cotizador; Tarifas with unsaved changes asks first. */
  const go = (next: QuotesPlace) => {
    if (place.kind === 'rates' && dirty) {
      setPending(next);

      return;
    }

    if (place.kind === 'studio' && studioDirty && next.kind !== 'studio') {
      setLeavingStudio(next);

      return;
    }

    if (next.kind !== 'studio') setStudioDirty(false);

    if (next.kind === 'rates') {
      setDraft(offered);
      setSaveError(null);
    } else {
      setDraft(null);
    }

    setActionError(null);
    setPlace(next);
  };

  const newQuote = () => go({ kind: 'wizard', quoteId: null, key: Date.now() });

  // "Nuevo presupuesto" in the title bar and ⌘N (App counts the requests).
  const handled = useRef(newRequest);

  useEffect(() => {
    if (newRequest === handled.current) return;

    handled.current = newRequest;
    newQuote();
  });

  // A follow-up notification was clicked (App switched to Cotizar).
  const opened = useRef(openRequest?.at ?? 0);

  useEffect(() => {
    if (!openRequest || openRequest.at === opened.current) return;

    opened.current = openRequest.at;
    void load().then(() => go({ kind: 'detail', quoteId: openRequest.id }));
  });

  const exitWizard = (quoteId: string | null) => {
    void load();

    if (quoteId) setSelectedId(quoteId);

    go({ kind: 'list', status: 'all', serviceId: null });
  };

  /** Runs an action of 01, 09 or 10, showing its error where Lina is. */
  const run = async (work: () => Promise<void>) => {
    setActionError(null);

    try {
      await work();
    } catch (error) {
      setActionError((error as Error).message);
    }
  };

  const toList = (quoteId: string) => {
    setSelectedId(quoteId);
    go({ kind: 'list', status: 'all', serviceId: null });
  };

  const downloadPdf = (quote: QuoteView) =>
    run(async () => {
      if (await api.saveQuotePdf(quote.id)) await load();
    });

  const showSent = (saved: SavedPdf) => {
    void load();
    setSelectedId(saved.quote.id);
    go({
      kind: 'sent',
      quoteId: saved.quote.id,
      path: saved.path,
      size: saved.size,
    });
  };

  const whatsapp = (quote: QuoteView) => run(async () => showSent(await api.whatsappQuote(quote.id)));

  const setFollowUp = (quote: QuoteView, on: boolean) =>
    run(async () => {
      await api.setFollowUp(quote.id, on);
      await load();
    });

  const deletePayment = async (quote: QuoteView, payment: QuotePayment) => {
    await api.deletePayment(quote.id, payment.id);
    await load();
  };

  const reveal = (quote: QuoteView) => run(() => api.revealQuotePdf(quote.id));

  const setAccepted = (quote: QuoteView, accepted: boolean) =>
    run(async () => {
      await api.setQuoteAccepted(quote.id, accepted);
      await load();
    });

  const duplicate = (quote: QuoteView) =>
    run(async () => {
      const copy = await api.duplicateQuote(quote.id);

      await load();
      go({ kind: 'wizard', quoteId: copy.id, key: Date.now() });
    });

  const reopen = () =>
    run(async () => {
      if (!reopening) return;

      const quote = await api.reopenQuote(reopening.id);

      setReopening(null);
      await load();
      go({ kind: 'wizard', quoteId: quote.id, key: Date.now() });
    });

  const addPayment = async (quote: QuoteView, payment: Omit<QuotePayment, 'id'>) => {
    await api.addPayment(quote.id, payment);
    await load();
  };

  const removeDraft = async () => {
    if (!deleting) return;

    try {
      await api.deleteQuote(deleting.id);
      setDeleting(null);
      await load();
    } catch (error) {
      setDeleteError((error as Error).message);
    }
  };

  const leave = () => {
    const next = pending;

    setPending(null);
    setDraft(null);

    if (next) setPlace(next);
  };

  const save = async (then?: () => void) => {
    if (!edited) return;

    setSaving(true);
    setSaveError(null);

    try {
      const saved = await api.saveRates({ services: edited });

      setRates(saved);
      setDraft(saved.services.filter(service => service.offered));
      then?.();
    } catch (error) {
      setSaveError((error as Error).message);
      setPending(null);
    } finally {
      setSaving(false);
    }
  };

  const placeQuote =
    place.kind === 'sent' || place.kind === 'detail' ? (quotes?.find(q => q.id === place.quoteId) ?? null) : null;

  let content;

  if (loadError) {
    content = (
      <main className='flex flex-1 items-center justify-center px-8'>
        <Typography variant='label' className='text-coral'>
          No se pudieron leer los presupuestos: {loadError}
        </Typography>
      </main>
    );
  } else if (mode === 'loading') {
    content = <main className='flex-1' />;
  } else if (place.kind === 'wizard') {
    content = (
      <QuoteWizard
        key={place.key}
        services={services}
        photoOf={photoOf}
        initial={quotes?.find(quote => quote.id === place.quoteId) ?? null}
        onExit={exitWizard}
        onRates={() => go({ kind: 'rates' })}
        onSent={showSent}
        onStudio={() => {
          void load();
          go({ kind: 'studio' });
        }}
      />
    );
  } else if ((place.kind === 'sent' || place.kind === 'detail') && placeQuote) {
    content =
      place.kind === 'sent' ? (
        <SentPage
          quote={placeQuote}
          path={place.path}
          size={place.size}
          error={actionError}
          onReveal={() => void reveal(placeQuote)}
          onView={() => go({ kind: 'detail', quoteId: placeQuote.id })}
          onBack={() => toList(placeQuote.id)}
          onFollowUp={on => void setFollowUp(placeQuote, on)}
        />
      ) : (
        <QuoteDetail
          key={placeQuote.id}
          quote={placeQuote}
          error={actionError}
          onDuplicate={() => void duplicate(placeQuote)}
          onEdit={() => setReopening(placeQuote)}
          onAccepted={accepted => void setAccepted(placeQuote, accepted)}
          onDownload={() => void downloadPdf(placeQuote)}
          onReveal={() => void reveal(placeQuote)}
          onPayment={payment => addPayment(placeQuote, payment)}
          onDeletePayment={payment => deletePayment(placeQuote, payment)}
          onResend={() => setEmailing(placeQuote)}
          onWhatsApp={() => void whatsapp(placeQuote)}
          onFollowUp={on => void setFollowUp(placeQuote, on)}
        />
      );
  } else if (place.kind === 'rates' && edited) {
    content = (
      <RatesPage
        services={edited}
        photoOf={photoOf}
        onEditService={library ? editService : null}
        setServices={setDraft}
        selectedId={serviceId}
        setSelectedId={setServiceId}
        dirty={dirty}
        saving={saving}
        error={saveError}
        onSave={() => void save()}
        onDiscard={() => setDraft(offered)}
      />
    );
  } else if (place.kind === 'studio') {
    content = <StudioPage quotes={quotes ?? []} services={services} onDirty={setStudioDirty} />;
  } else if (mode === 'empty') {
    content = <FirstTime onRates={() => go({ kind: 'rates' })} onNew={newQuote} />;
  } else if (list) {
    const service = services.find(s => s.id === list.serviceId);

    content = (
      <>
        <QuoteList
          scope={scope}
          rows={shown}
          total={rows.length}
          crumb={service?.name ?? STATUS_CRUMB[list.status]}
          status={list.status}
          setStatus={status => go({ ...list, status })}
          sort={sort}
          setSort={setSort}
          search={search.trim()}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
          onRates={() => go({ kind: 'rates' })}
        />
        <QuoteInspector
          quote={selected}
          onEdit={quote => go({ kind: 'wizard', quoteId: quote.id, key: Date.now() })}
          onView={quote => go({ kind: 'detail', quoteId: quote.id })}
          onDownload={quote => void downloadPdf(quote)}
          error={actionError}
          onDelete={quote => {
            setDeleteError(null);
            setDeleting(quote);
          }}
        />
      </>
    );
  }

  return (
    <>
      {place.kind !== 'wizard' && (
        <QuotesSidebar
          rows={rows}
          services={services}
          place={placeQuote ? { kind: 'list', status: placeQuote.status, serviceId: null } : place}
          onPlace={go}
          manage={
            library && {
              sanityOf,
              onNew: () => setEditingService({ target: null }),
              onEdit: editService,
              onDelete: id => {
                const target = sanityOf(id);

                if (target) setDeletingService({ target, id });
              },
            }
          }
        />
      )}
      {content}
      {library && editingService && (
        <ServiceDialog
          library={library}
          editing={editingService.target}
          name={editingService.name}
          onSave={onSave}
          onClose={() => setEditingService(null)}
        />
      )}
      {deletingService && (
        <DeleteServiceDialog
          target={deletingService.target}
          quotes={rows.filter(row => row.quote.serviceId === deletingService.id).length}
          onSave={async target => {
            await onSave(target);

            // Without quotes it leaves the sidebar too: nothing to filter by.
            const { id } = deletingService;

            if (list?.serviceId === id && !rows.some(row => row.quote.serviceId === id))
              setPlace({ kind: 'list', status: 'all', serviceId: null });
          }}
          onClose={() => setDeletingService(null)}
        />
      )}
      <Dialog
        id='rates-unsaved'
        title='Tienes cambios sin guardar'
        voice='en tus tarifas'
        isOpen={pending !== null}
        onClose={() => setPending(null)}
        actions={
          <>
            <Button color='primary' variant='text' size='small' onClick={() => setPending(null)}>
              Seguir editando
            </Button>
            <Button color='primary' variant='outlined' size='small' onClick={leave}>
              Descartar
            </Button>
            <Button color='accent' variant='solid' size='small' disabled={saving} onClick={() => void save(leave)}>
              Guardar
            </Button>
          </>
        }
      >
        <p className='t-body text-ash'>
          Si sales sin guardar, Tarifas vuelve a como estaba. Los presupuestos que ya existen no cambian en ningún caso.
        </p>
      </Dialog>
      <EmailDialog
        quote={emailing}
        onClose={() => setEmailing(null)}
        onSent={saved => {
          setEmailing(null);
          showSent(saved);
        }}
        onStudio={() => {
          setEmailing(null);
          go({ kind: 'studio' });
        }}
      />
      <Dialog
        id='studio-unsaved'
        title='Tienes cambios sin guardar'
        voice='en los datos del PDF'
        isOpen={leavingStudio !== null}
        onClose={() => setLeavingStudio(null)}
        actions={
          <>
            <Button color='primary' variant='text' size='small' onClick={() => setLeavingStudio(null)}>
              Seguir editando
            </Button>
            <Button
              color='primary'
              variant='outlined'
              size='small'
              onClick={() => {
                const next = leavingStudio;

                setLeavingStudio(null);
                setStudioDirty(false);

                if (next) setPlace(next);
              }}
            >
              Descartar
            </Button>
          </>
        }
      >
        <p className='t-body text-ash'>Si sales, los datos del PDF vuelven a como estaban guardados.</p>
      </Dialog>
      <Dialog
        id='quote-reopen'
        title='¿Editar el presupuesto?'
        voice={reopening ? `el ${reopening.number}` : undefined}
        isOpen={reopening !== null}
        onClose={() => setReopening(null)}
        error={actionError}
        actions={
          <>
            <Button color='primary' variant='text' size='small' onClick={() => setReopening(null)}>
              Cancelar
            </Button>
            <Button color='accent' variant='solid' size='small' onClick={() => void reopen()}>
              Volver a borrador
            </Button>
          </>
        }
      >
        <p className='t-body text-ash'>
          Vuelve a ser un borrador con el mismo número y se abre en el paso del PDF. Al descargarlo de nuevo queda
          enviado otra vez, con una nueva fecha de vencimiento. El PDF que ya guardaste no se borra.
        </p>
      </Dialog>
      <Dialog
        id='quote-delete-draft'
        title='¿Eliminar el borrador?'
        voice={deleting ? `el ${deleting.number}` : undefined}
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        error={deleteError}
        actions={
          <>
            <Button color='primary' variant='text' size='small' onClick={() => setDeleting(null)}>
              Cancelar
            </Button>
            <Button color='alert' variant='solid' size='small' onClick={() => void removeDraft()}>
              Eliminar borrador
            </Button>
          </>
        }
      >
        <p className='t-body text-ash'>
          Se borra de este equipo y no se puede deshacer. Su número no se vuelve a usar: el próximo presupuesto sigue
          con el siguiente.
        </p>
      </Dialog>
    </>
  );
};
