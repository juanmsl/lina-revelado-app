/**
 * Cloudinary in memory: the Admin and Upload API calls the app makes (cloudinary.ts), and a drawn picture for every
 * delivery URL. An unknown call answers 404 with its path, so a new one is noticed.
 */
const PHOTOS = 'lina/photos/';
const TRANSFORMATIONS = ['page', 'tiny', 'small', 'thumb', 'large', 'full', 'view'].map(name => `lina_${name}`);

const hash = text => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);

/** A landscape of flat shapes whose colors come from the photo's name, so photos can be told apart. */
const drawing = (id, { width, height }, version) => {
  const hue = hash(id) % 360;
  const name = id.split('/').pop();
  const size = Math.round(Math.min(width, height) / 22);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 35% 30%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 55% 65%)"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#s)"/>
<circle cx="${width * 0.7}" cy="${height * 0.35}" r="${Math.min(width, height) * 0.1}" fill="hsl(${(hue + 60) % 360} 70% 82%)"/>
<path d="M0 ${height * 0.7}L${width * 0.35} ${height * 0.45}L${width * 0.6} ${height * 0.68}L${width * 0.8} ${height * 0.55}L${width} ${height * 0.72}V${height}H0Z" fill="hsl(${hue} 30% 18%)"/>
<text x="50%" y="52%" font-family="Menlo" font-size="${size}" fill="#fff" fill-opacity=".8" text-anchor="middle">${name} · ${version}</text></svg>`;
};

/** The fields of a multipart body, with files as buffers. Repeated names become arrays. */
const multipart = body => {
  const text = body.toString('latin1');
  const boundary = text.slice(0, text.indexOf('\r\n'));
  const fields = {};

  for (const part of text.split(boundary).slice(1, -1)) {
    const split = part.indexOf('\r\n\r\n');
    const [, name] = /name="([^"]+)"/.exec(part.slice(0, split)) ?? [];
    const raw = Buffer.from(part.slice(split + 4).replace(/\r\n(--)?$/, ''), 'latin1');

    if (name) fields[name] = /filename=/.test(part.slice(0, split)) ? raw : raw.toString('utf8');
  }

  return fields;
};

export const fakeCloudinary = ({ photos, sizeOf }) => {
  const assets = new Map();

  const derivedFor = (watermark, bytes) =>
    TRANSFORMATIONS.filter(name => (name === 'lina_page') !== watermark).map((name, i) => ({
      transformation: `t_${name}`,
      format: 'jpg',
      bytes: Math.round(bytes * (0.1 + i * 0.12)),
    }));

  const save = (id, { width, height, watermark, file = null }) => {
    const bytes = file?.length ?? Math.round(width * height * 0.3);

    assets.set(id, {
      public_id: id,
      width,
      height,
      bytes,
      created_at: '2026-12-01T15:00:00Z',
      derived: derivedFor(watermark, bytes),
      file,
    });

    return assets.get(id);
  };

  for (const { file, width, height, watermark } of photos) {
    save(`${PHOTOS}${file.replace(/\.[^.]+$/, '')}`, { width, height, watermark });
  }

  // The app asks for lina_page alone for a photo without watermark.
  const withWatermark = eager => !/^t_lina_page$|^lina_page$/.test(String(eager ?? ''));
  const visible = ({ file: _file, ...asset }) => asset;

  const remove = (ids, keepOriginal) => {
    const deleted = {};

    for (const id of ids) {
      deleted[id] = assets.has(id) ? 'deleted' : 'not_found';

      if (keepOriginal && assets.has(id)) assets.get(id).derived = [];
      else assets.delete(id);
    }

    return { deleted };
  };

  /** One API call → [status, body]. */
  const api = (method, url, headers, body) => {
    const path = decodeURIComponent(url.pathname).replace(/^\/v1_1\/[^/]+\//, '');
    const type = String(headers?.['Content-Type'] ?? '');
    const params = new URLSearchParams(url.search);

    if (method !== 'GET' && type.includes('urlencoded')) {
      for (const [name, value] of new URLSearchParams(body.toString())) params.append(name, value);
    }

    if (method === 'GET' && path === 'ping') return [200, { status: 'ok' }];

    if (method === 'GET' && path === 'usage') {
      return [200, { credits: { usage: 3.2, limit: 25 }, resources: assets.size, derived_resources: assets.size * 6 }];
    }

    if (path === 'transformations' && method === 'GET') {
      return [200, { transformations: TRANSFORMATIONS.map(name => ({ name: `t_${name}`, named: true })) }];
    }

    if (path.startsWith('transformations')) {
      return method === 'POST' ? [409, { error: { message: 'Already exists' } }] : [200, { message: 'updated' }];
    }

    if (path === 'resources/image/upload/lina/watermark') return [200, { public_id: 'lina/watermark' }];

    if (path === 'resources/image/authenticated') {
      if (method === 'GET') return [200, { resources: [...assets.values()].map(visible) }];

      if (method === 'DELETE') {
        const ids = [...params].filter(([name]) => /^public_ids/.test(name)).map(([, value]) => value);

        return [200, remove(ids, params.get('keep_original') === 'true')];
      }
    }

    if (method === 'GET' && path.startsWith('resources/image/authenticated/')) {
      const asset = assets.get(path.slice('resources/image/authenticated/'.length));

      return asset ? [200, visible(asset)] : [404, { error: { message: 'Resource not found' } }];
    }

    if (method === 'POST' && path === 'image/upload') {
      const fields = multipart(body);

      if (fields.public_id === 'lina/watermark') return [200, { public_id: fields.public_id }];

      return [
        200,
        visible(
          save(fields.public_id, { ...sizeOf(fields.file), watermark: withWatermark(fields.eager), file: fields.file }),
        ),
      ];
    }

    if (method === 'POST' && path === 'image/explicit') {
      const fields = type.includes('multipart') ? multipart(body) : Object.fromEntries(params);
      const asset = assets.get(fields.public_id);

      if (!asset) return [404, { error: { message: 'Resource not found' } }];

      asset.derived = derivedFor(withWatermark(fields.eager), asset.bytes);

      return [200, visible(asset)];
    }

    return [404, { error: { message: `Fake Cloudinary: ${method} ${path} is not supported` } }];
  };

  /** A delivery URL (https://res.cloudinary.com/…) → the uploaded file or a drawing. */
  const image = url => {
    const path = decodeURIComponent(url.pathname);
    const [, version = 'original'] = /\/t_(lina_\w+)\//.exec(path) ?? [];
    const id = path.slice(path.indexOf(PHOTOS)).replace(/\.\w+$/, '');
    const asset = path.includes(PHOTOS) ? assets.get(id) : undefined;

    if (!asset) return new Response('Not found', { status: 404 });

    return asset.file
      ? new Response(asset.file, { headers: { 'Content-Type': 'image/jpeg' } })
      : new Response(drawing(id, asset, version), { headers: { 'Content-Type': 'image/svg+xml' } });
  };

  return { api, image };
};
