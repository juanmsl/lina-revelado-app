import type { ChangeField, Fact } from './api';

/**
 * "Ficha del proyecto": the facts of a project (Sanity `facts`), which the site lists on its page in this order. The
 * site adds "Fotos" by itself, counted from the project's photos, and skips any stored one.
 */
export const PHOTOS_LABEL = 'Fotos';

const sameLabel = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export const trimFacts = (facts: Array<Fact>): Array<Fact> =>
  facts.map(({ label, value }) => ({ label: label.trim(), value: value.trim() }));

/** Why these facts cannot be saved, or null. */
export const factsError = (facts: Array<Fact>): string | null => {
  if (facts.some(f => !f.label.trim() || !f.value.trim())) {
    return 'Escribe la etiqueta y el valor de cada dato, o quita la fila.';
  }

  if (facts.some(f => sameLabel(f.label, PHOTOS_LABEL))) {
    return '«Fotos» ya sale en el sitio: se cuenta sola. Usa otra etiqueta.';
  }

  const repeated = facts.find((f, i) => facts.findIndex(other => sameLabel(other.label, f.label)) !== i);

  return repeated ? `La etiqueta «${repeated.label.trim()}» está repetida.` : null;
};

/** The facts as Sanity stores them, with the same keys as the site's first import. Throws when they are not valid. */
export const factDocuments = (facts: Array<Fact>) => {
  const error = factsError(facts);

  if (error) throw new Error(error);

  return trimFacts(facts).map((fact, i) => ({ _key: `fact${i}`, _type: 'fact', ...fact }));
};

/** 06 · Publicar: one line per fact added, changed or removed, and one when the ones that stay changed places. */
export const factChanges = (before: Array<Fact>, after: Array<Fact>): Array<ChangeField> => {
  const valueIn = (facts: Array<Fact>, label: string) => facts.find(f => f.label === label)?.value;
  const labels = [...new Set([...after, ...before].map(f => f.label))];
  const fields = labels
    .map(label => ({
      label: `Ficha · ${label}`,
      before: valueIn(before, label) ?? '—',
      after: valueIn(after, label) ?? '—',
    }))
    .filter(field => field.before !== field.after);
  const order = (facts: Array<Fact>, others: Array<Fact>) =>
    facts.map(f => f.label).filter(label => valueIn(others, label) !== undefined);

  return JSON.stringify(order(before, after)) === JSON.stringify(order(after, before))
    ? fields
    : [...fields, { label: 'Ficha', before: null, after: 'Datos en otro orden' }];
};
