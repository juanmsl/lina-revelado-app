import { useEffect, useRef } from 'react';

/**
 * A `ref` for the content of a dialog that deletes: the safe button (class `dialog-cancel`) gets the focus, so Enter
 * right after opening cancels. A ref and not an effect, because Polpo mounts the content after the dialog itself.
 */
export const focusCancel = (content: HTMLElement | null) =>
  content?.querySelector<HTMLButtonElement>('.dialog-cancel')?.focus();

/** Escape closes the dialog. Polpo's Modal only does it with `closeOnClickOutside`. An open select closes first. */
export const useEscape = (onEscape: () => void) => {
  const latest = useRef(onEscape);

  useEffect(() => {
    latest.current = onEscape;
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('.select-options')) latest.current();
    };

    // Capture: before Polpo's select closes its menu, or it would look like there was none open.
    window.addEventListener('keydown', onKey, true);

    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
};
