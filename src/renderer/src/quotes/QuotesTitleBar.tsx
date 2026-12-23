import { Button, Input, Typography } from 'polpo/components';
import { useEffect, useRef } from 'react';
import { LuPlus, LuSearch } from 'react-icons/lu';

type Props = {
  search: string;
  setSearch: (search: string) => void;
  /** The search only works on the list of quotes (not on Tarifas or the first-time state). */
  searchEnabled: boolean;
  /** "Nuevo presupuesto" (also ⌘N in the menu): opens step 1 of the wizard. */
  onNew: () => void;
};

/**
 * Figma "Barra de título · Cotizador": brand, search by client or number, "Nuevo presupuesto" and the theme. Like
 * Revelado's, it drags the window and leaves room for the traffic lights.
 */
export const QuotesTitleBar = ({ search, setSearch, searchEnabled, onNew }: Props) => {
  const searchRef = useRef<HTMLInputElement>(null);

  // ⌘K focuses the search, as the hint in the field says. This bar is only mounted while Cotizar is on screen.
  useEffect(() => {
    if (!searchEnabled) return undefined;

    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };

    window.addEventListener('keydown', onKey);

    return () => window.removeEventListener('keydown', onKey);
  }, [searchEnabled]);

  return (
    <header className='app-drag flex h-12 shrink-0 items-center gap-3.5 border-b border-border bg-background-paper pr-4 pl-24'>
      <div className='flex items-baseline gap-2'>
        <Typography variant='header4' noPadding className='font-title font-extrabold'>
          Cotizador
        </Typography>
        <Typography variant='body' noPadding className='font-serif text-[1.05rem] text-ash italic'>
          presupuestos de Lina
        </Typography>
      </div>
      <div className='flex-1' />
      <div className='app-no-drag title-search relative w-80'>
        <Input
          ref={searchRef}
          name='quote-search'
          type='search'
          value={search}
          setValue={setSearch}
          placeholder='Buscar por cliente o número…'
          leftIcon={LuSearch}
          disabled={!searchEnabled}
        />
        {!search && (
          <kbd className='pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 font-code t-small text-smoke'>
            ⌘K
          </kbd>
        )}
      </div>
      <div className='flex-1' />
      <div className='app-no-drag flex items-center gap-3.5'>
        <Button color='accent' variant='solid' size='small' onClick={onNew}>
          <LuPlus /> Nuevo presupuesto
        </Button>
      </div>
    </header>
  );
};
