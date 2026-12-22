import type { Library, Photo, Project } from '../../shared/api';

/** "a, b y c" ("e" before an i sound: "Amazonas e Interiores"). */
export const joinNames = (names: Array<string>) => {
  if (names.length < 2) return names[0] ?? '';

  const last = names[names.length - 1];

  return `${names.slice(0, -1).join(', ')} ${/^h?[ií](?!e)/i.test(last) ? 'e' : 'y'} ${last}`;
};

/** "galería y vista previa", "portada" …: where some photos appear in a project. */
export const placesIn = (project: Project, keys: Array<string>) =>
  joinNames(
    [
      project.coverKey && keys.includes(project.coverKey) && 'portada',
      project.gallery.some(r => r.keys.some(k => keys.includes(k))) && 'galería',
      project.preview.some(r => r.keys.some(k => keys.includes(k))) && 'vista previa',
      project.blueToColorKey && keys.includes(project.blueToColorKey) && 'bloque de azul a color',
    ].filter((place): place is string => Boolean(place)),
  );

/** Select options for a project's new cover: its photos that stay, by title (plus the file when two share it). */
export const coverCandidates = (library: Library, project: Project, leaving: Array<string>) => {
  const stay = project.photoKeys
    .filter(key => !leaving.includes(key))
    .map(key => library.photos.find(p => p.key === key))
    .filter((p): p is Photo => Boolean(p));

  return stay.map(p => ({
    photo: p,
    label: stay.filter(o => o.title === p.title).length > 1 ? `${p.title} · ${p.file}` : p.title,
  }));
};

/** Where a selection comes from: "de Amazonas", "todas las de Amazonas", "de 4 proyectos"; null for no project. */
export const originOf = (projects: Array<Project>, keys: Array<string>) => {
  if (!projects.length) return null;

  if (projects.length > 2) return `de ${projects.length} proyectos`;

  const all = projects.length === 1 && projects[0].photoKeys.every(key => keys.includes(key));

  return `${all ? 'todas las de' : 'de'} ${joinNames(projects.map(p => p.title))}`;
};
