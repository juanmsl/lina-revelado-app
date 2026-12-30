/** Invented content for the fake Sanity: the same document shapes as the site (lina-nieto, scripts/sanity/content.mjs). */
const ref = id => ({ _type: 'reference', _ref: id });

const CATEGORIES = [
  ['landscape', 'Paisaje', 'de paisaje', 'Paisaje y naturaleza', 'riverSunset'],
  ['architecture', 'Arquitectura', 'de arquitectura', 'Arquitectura e interiores', 'loftStairs'],
  ['people', 'Personas', 'de personas', 'Retrato', 'windowPortrait'],
];

/** key, title, width, height, place, extra fields. */
const PHOTOS = [
  ['lina', 'Lina Nieto', 1200, 1200, '', { watermark: false }],
  [
    'riverSunset',
    'Atardecer en el río',
    3000,
    2000,
    'Amazonas',
    {
      camera: { iso: 400, exposure: '1/250', aperture: 5.6, focalLength: 35 },
      latitude: { degrees: 4, minutes: 14, hemisphere: 'S' },
      longitude: { degrees: 69, minutes: 58, hemisphere: 'O' },
      altitude: '80m',
    },
  ],
  ['riverHouses', 'Casas sobre el agua', 3000, 2000, 'Amazonas', {}],
  ['riverCanoe', 'Canoa al amanecer', 2000, 3000, 'Amazonas', {}],
  ['goldenSky', 'Cielo dorado', 3000, 1690, 'Amazonas', {}],
  ['mountainFog', 'Niebla en el páramo', 3000, 2000, 'Sumapaz', { provisional: true }],
  ['loftStairs', 'Escalera del loft', 2000, 3000, 'Bogotá', {}],
  ['restaurantBar', 'La barra', 3000, 2000, 'Bogotá', {}],
  ['brickFacade', 'Fachada de ladrillo', 2400, 3000, 'Bogotá', {}],
  ['windowPortrait', 'Retrato junto a la ventana', 2000, 3000, 'Chapinero', {}],
  ['coupleHug', 'Abrazo', 3000, 2000, 'La Calera', {}],
  ['parkWalk', 'Paseo por el parque', 3000, 2000, 'Usaquén', {}],
  // In no project.
  ['looseLeaf', 'Hoja suelta', 2000, 2000, '', {}],
];

/** slug, category, title, subtitle, cover, gallery rows. */
const PROJECTS = [
  ['amazonas', 'landscape', 'Amazonas', 'Río y selva', 'riverSunset', [['riverHouses', 'riverCanoe'], ['goldenSky']]],
  ['paramo', 'landscape', 'Páramo', 'Sobre las nubes', 'mountainFog', []],
  ['interiores', 'architecture', 'Interiores', 'Luz y materia', 'loftStairs', [['restaurantBar', 'brickFacade']]],
  ['retratos', 'people', 'Retratos', 'Luz natural', 'windowPortrait', [['coupleHug', 'parkWalk']]],
];

const kebab = key => key.replace(/[A-Z]/g, c => `-${c.toLowerCase()}`);
const rows = (name, list) =>
  list.map((keys, i) => ({
    _key: `${name}${i}`,
    _type: 'photoRow',
    photos: keys.map((key, j) => ({ _key: `${name}${i}${j}`, ...ref(`photo-${key}`) })),
  }));

/** Photos in Sanity without a file in Cloudinary ("Pendientes de subir"). */
export const NOT_UPLOADED = ['photo-parkWalk'];

export const documents = () => [
  ...CATEGORIES.map(([key, label, voice, service, photo], order) => ({
    _id: `category-${key}`,
    _type: 'category',
    key,
    slug: { _type: 'slug', current: label.toLowerCase() },
    label,
    title: 'Fotografía',
    voice,
    order,
    services: [
      {
        _key: 'main',
        enabled: true,
        title: service,
        description: `Servicio de prueba: ${service.toLowerCase()}.`,
        photo: ref(`photo-${photo}`),
      },
    ],
  })),
  ...PHOTOS.map(([key, title, width, height, region, extra]) => ({
    _id: `photo-${key}`,
    _type: 'photo',
    key,
    file: `${kebab(key)}.jpg`,
    width,
    height,
    title,
    description: `Foto de prueba: ${title.toLowerCase()}.`,
    ...(region && { region }),
    watermark: true,
    provisional: false,
    ...extra,
  })),
  ...PROJECTS.map(([slug, category, title, subtitle, cover, gallery], order) => ({
    _id: `project-${slug}`,
    _type: 'project',
    slug: { _type: 'slug', current: slug },
    order,
    category: ref(`category-${category}`),
    title,
    subtitle,
    summary: `Proyecto de prueba: ${title}.`,
    facts: [{ _key: 'type', label: 'Tipo', value: subtitle }],
    cover: ref(`photo-${cover}`),
    preview: rows('preview', [[cover]]),
    gallery: rows('gallery', gallery),
  })),
];
