/**
 * Runs the built app (out/) with everything outside it replaced, started by scripts/try-app.mjs:
 *
 * - data, Documents and temporary files in a throwaway folder;
 * - Sanity, Cloudinary, Resend and the Vercel Deploy Hook in memory; any other address is refused, in the main process
 *   and in the window;
 * - the Keychain, the clipboard, notifications, file dialogs and everything that opens another app.
 *
 * Every call goes to calls.jsonl, and fail.json makes a service fail. It replaces all this before loading the app.
 */
import { randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import https from 'node:https';
import { syncBuiltinESMExports } from 'node:module';
import { Socket } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable, Writable } from 'node:stream';
import { pathToFileURL } from 'node:url';

import {
  BrowserWindow,
  Notification,
  app,
  clipboard,
  dialog,
  nativeImage,
  safeStorage,
  session,
  shell,
} from 'electron';

import { fakeCloudinary } from './cloudinary.mjs';
import { NOT_UPLOADED, documents } from './content.mjs';
import { fakeSanity } from './sanity.mjs';

const root = resolve(import.meta.dirname, '../..');
const folder = process.env.REVELADO_FAKE_DIR;

if (!folder || !realpathSync(folder).startsWith(realpathSync(tmpdir()))) {
  throw new Error('REVELADO_FAKE_DIR must be a temporary folder: start this with scripts/try-app.mjs');
}

const data = join(folder, 'data');
const empty = process.env.REVELADO_FAKE_EMPTY === '1';

for (const name of ['data', 'documents', 'pictures']) mkdirSync(join(folder, name), { recursive: true });

app.setAppPath(root);
app.setName('Revelado (datos falsos)');
app.setVersion(JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version);
app.setPath('userData', data);
app.setPath('sessionData', data);
app.setPath('documents', join(folder, 'documents'));

const log = (service, detail) =>
  appendFileSync(
    join(folder, 'calls.jsonl'),
    `${JSON.stringify({ at: new Date().toISOString(), service, ...detail })}\n`,
  );

/** Whether `try-app fail <service>` is on. */
const failing = service => {
  const file = join(folder, 'fail.json');

  return existsSync(file) && JSON.parse(readFileSync(file, 'utf8')).includes(service);
};

// ── What the app sees outside ───────────────────────────────────────────────────────────────────────────────────────

const docs = documents();
const sanity = fakeSanity(docs);
const cloudinary = fakeCloudinary({
  photos: docs.filter(doc => doc._type === 'photo' && !NOT_UPLOADED.includes(doc._id)),
  sizeOf: file => nativeImage.createFromBuffer(file).getSize(),
});
const failure = (service, status = 500) =>
  Response.json(
    { message: `Falla simulada de ${service}`, error: { description: `Falla simulada de ${service}` } },
    { status },
  );

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input instanceof Request ? input.url : input);
  const method = init.method ?? 'GET';

  if (url.hostname.endsWith('.api.sanity.io')) {
    const write = url.pathname.includes('/mutate/');

    log('sanity', {
      method,
      ...(write ? { mutations: JSON.parse(init.body).mutations } : { query: url.searchParams.get('query') }),
    });

    return failing('sanity') || (write && failing('sanity-writes')) ? failure('Sanity') : sanity.handle(url, init);
  }

  if (url.href.startsWith('https://api.vercel.com/v1/integrations/deploy/')) {
    log('vercel', { method });

    return failing('vercel') ? failure('Vercel') : Response.json({ job: { id: randomUUID(), state: 'PENDING' } });
  }

  if (url.href === 'https://api.resend.com/emails') {
    const { attachments, ...email } = JSON.parse(init.body);

    log('resend', { email, attachments: attachments?.map(a => a.filename) });

    return failing('resend') ? failure('Resend') : Response.json({ id: randomUUID() });
  }

  log('refused', { method, url: url.origin });
  throw new TypeError(`Fake network: ${url.origin} is refused`);
};

https.request = (options, callback) => {
  const url = new URL(`https://${options.hostname ?? options.host}${options.path ?? options.pathname}`);
  const chunks = [];
  const request = new Writable({
    write(chunk, encoding, done) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, encoding));
      done();
    },
    final(done) {
      done();

      if (url.hostname !== 'api.cloudinary.com') {
        log('refused', { method: options.method, url: url.origin });
        request.destroy(new Error(`Fake network: ${url.origin} is refused`));

        return;
      }

      const path = decodeURIComponent(url.pathname);

      log('cloudinary', { method: options.method, path });

      const [status, body] = failing('cloudinary')
        ? [500, { error: { message: 'Falla simulada de Cloudinary' } }]
        : cloudinary.api(options.method, url, options.headers, Buffer.concat(chunks));

      setTimeout(
        () =>
          callback?.(
            Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { statusCode: status, headers: {} }),
          ),
        60,
      );
    },
  });

  request.setTimeout = () => request;
  request.abort = () => request.destroy();

  return request;
};
syncBuiltinESMExports();

// The last barrier: whatever gets here some other way cannot leave this computer.
const { connect } = Socket.prototype;

Socket.prototype.connect = function guarded(...args) {
  const [target] = Array.isArray(args[0]) ? args[0] : args;
  const host = typeof target === 'object' ? target?.host : args[1];

  if (target?.path || ['localhost', '127.0.0.1', '::1'].includes(host ?? 'localhost')) return connect.apply(this, args);

  log('refused', { host });

  return this.destroy(new Error(`Fake network: ${host} is refused`));
};
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND , EXCLUDE 127.0.0.1');

// ── What the app does on this Mac ───────────────────────────────────────────────────────────────────────────────────

const encrypt = text => Buffer.from(`fake:${text}`);

Object.assign(safeStorage, {
  isAsyncEncryptionAvailable: async () => true,
  encryptStringAsync: async text => encrypt(text),
  decryptStringAsync: async buffer => ({ result: buffer.toString().replace(/^fake:/, ''), shouldReEncrypt: false }),
});
Object.assign(shell, {
  openExternal: async url => log('open', { url }),
  showItemInFolder: path => log('finder', { path }),
});
clipboard.writeText = text => log('clipboard', { text });
Notification.prototype.show = function show() {
  log('notification', { title: this.title, body: this.body });
};

/** Two photos to import: JPEGs of flat color, one wide and one tall. */
const pictures = () =>
  [
    ['Playa al Atardecer.jpg', 1800, 1200, [60, 120, 210]],
    ['Puerta azul.jpg', 1200, 1800, [170, 110, 50]],
  ].map(([name, width, height, bgr]) => {
    const file = join(folder, 'pictures', name);
    const pixels = Buffer.alloc(width * height * 4);

    for (let i = 0; i < width * height; i += 1) {
      const shade = 0.5 + (0.5 * Math.floor(i / width)) / height;

      pixels.set([...bgr.map(c => c * shade), 255], i * 4);
    }

    if (!existsSync(file)) writeFileSync(file, nativeImage.createFromBitmap(pixels, { width, height }).toJPEG(85));

    return file;
  });

Object.assign(dialog, {
  showOpenDialog: async (...args) => {
    const { title, properties = [] } = args.at(-1);
    const files = properties.includes('openDirectory') ? [join(folder, 'documents')] : pictures();
    const filePaths = properties.includes('multiSelections') ? files : files.slice(0, 1);

    log('dialog', { title, filePaths });

    return { canceled: false, filePaths };
  },
  showSaveDialog: async (...args) => {
    const { title, defaultPath } = args.at(-1);

    log('dialog', { title, filePath: defaultPath });

    return { canceled: false, filePath: defaultPath };
  },
});

// It must not take the keyboard from whoever is using the computer.
BrowserWindow.prototype.show = BrowserWindow.prototype.showInactive;
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-renderer-backgrounding');

void app.whenReady().then(() => {
  session.defaultSession.protocol.handle('https', request => {
    const url = new URL(request.url);

    if (url.hostname === 'res.cloudinary.com') return cloudinary.image(url);

    log('refused', { url: url.origin });

    return new Response('Refused', { status: 403 });
  });
});

// ── A configured app with some work done ────────────────────────────────────────────────────────────────────────────

if (!empty) {
  const write = (name, value) => writeFileSync(join(data, name), JSON.stringify(value, null, 2));
  const before = (id, changes) => ({
    doc: { ...docs.find(doc => doc._id === id), ...changes },
    at: '2026-12-07T15:00:00Z',
  });

  write('settings.json', {
    sanityProjectId: 'fake',
    sanityDataset: 'production',
    lastPublishedAt: '2026-12-07T15:00:00Z',
    lastPublishDeployed: true,
    changed: ['photo-brickFacade'],
    unpublished: ['photo-riverSunset', 'project-interiores'],
  });
  write('snapshots.json', {
    'photo-riverSunset': before('photo-riverSunset', { title: 'Río al atardecer' }),
    'project-interiores': before('project-interiores', { subtitle: 'Espacios' }),
  });
  write(
    'secrets.json',
    Object.fromEntries(
      Object.entries({
        cloudinaryUrl: 'cloudinary://123456789012345:fake-secret@fake-cloud',
        sanityToken: 'fake-token',
        deployHookUrl: 'https://api.vercel.com/v1/integrations/deploy/fake',
        resendApiKey: 're_fake_key_0000',
      }).map(([name, value]) => [name, encrypt(value).toString('base64')]),
    ),
  );
}

await import(pathToFileURL(join(root, 'out/main/index.js')).href);
