import type { ComponentProps, ComponentType, SVGProps } from 'react';

import { cn } from 'polpo/helpers';
import { LuImage, LuLightbulb, LuLightbulbOff, LuRefreshCw, LuSettings } from 'react-icons/lu';

import { toggleTheme, useTheme } from '../../theme';

import { QuoteIcon } from './QuoteIcon';

import type { AppPart } from '../../../../shared/api';

type Props = {
  active: AppPart;
  onSelect: (part: AppPart) => void;
  /** Reads Sanity and Cloudinary again: only for Fotos. */
  onRefresh: () => void;
  isRefreshing: boolean;
};

type Item = { part: AppPart; label: string; shortcut: string; icon: ComponentType<SVGProps<SVGSVGElement>> };

const TOP: Array<Item> = [
  { part: 'photos', label: 'Fotos', shortcut: '⌘1', icon: LuImage },
  { part: 'quotes', label: 'Cotizar', shortcut: '⌘2', icon: QuoteIcon },
];

const SETTINGS: Item = { part: 'settings', label: 'Ajustes', shortcut: '⌘,', icon: LuSettings };

type RailButtonProps = Omit<ComponentProps<'button'>, 'className' | 'children' | 'type'> & {
  icon: Item['icon'];
  label: string;
  active?: boolean;
  /** Its icon turns while it works. */
  busy?: boolean;
};

const RailButton = ({ icon: Icon, label, active = false, busy = false, ...props }: RailButtonProps) => (
  <button
    type='button'
    className={cn(
      'flex w-12 flex-col items-center gap-1 rounded-lg pt-2 pb-1.5 transition-colors',
      active ? 'bg-raised' : 'enabled:hover:bg-raised/60',
      !busy && 'disabled:opacity-40',
    )}
    aria-busy={busy || undefined}
    {...props}
  >
    <Icon
      className={cn(
        'size-[1.125rem]',
        active ? 'text-gold' : 'text-smoke',
        busy && 'animate-spin motion-reduce:animate-none',
      )}
    />
    <span className={cn('font-code text-[0.5625rem] font-medium', active ? 'text-foreground' : 'text-smoke')}>
      {label}
    </span>
  </button>
);

const PartButton = ({ item, active, onSelect }: { item: Item; active: boolean; onSelect: Props['onSelect'] }) => (
  <RailButton
    icon={item.icon}
    label={item.label}
    active={active}
    onClick={() => onSelect(item.part)}
    aria-current={active ? 'page' : undefined}
    title={`${item.label} (${item.shortcut})`}
  />
);

/** Figma "Cambiar tema", with the bulb of the site's light switch: off in dark, on in light. */
const ThemeButton = () => {
  const light = useTheme() === 'light';
  const label = light ? 'Apagar la luz' : 'Encender la luz';

  return (
    <RailButton
      icon={light ? LuLightbulb : LuLightbulbOff}
      label='Luz'
      onClick={() => void toggleTheme()}
      aria-label={label}
      aria-pressed={light}
      title={label}
    />
  );
};

/**
 * Figma "Riel de apps": the 60 px column at the far left that switches between Fotos (Revelado) and Cotizar (the
 * Cotizador), with Recargar, the light switch and the global Ajustes at the bottom.
 */
export const AppRail = ({ active, onSelect, onRefresh, isRefreshing }: Props) => (
  <nav
    aria-label='Apps'
    className='flex w-15 shrink-0 flex-col items-center gap-1.5 border-r border-border bg-background py-3.5'
  >
    {TOP.map(item => (
      <PartButton key={item.part} item={item} active={active === item.part} onSelect={onSelect} />
    ))}
    <div className='flex-1' />
    <RailButton
      icon={LuRefreshCw}
      label='Recargar'
      busy={isRefreshing}
      disabled={isRefreshing || active !== 'photos'}
      onClick={onRefresh}
      aria-label='Recargar: volver a leer Sanity y Cloudinary'
      title='Volver a leer Sanity y Cloudinary'
    />
    <ThemeButton />
    <PartButton item={SETTINGS} active={active === 'settings'} onSelect={onSelect} />
  </nav>
);
