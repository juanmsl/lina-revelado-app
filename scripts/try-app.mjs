/* eslint-disable no-console -- CLI script: its results go to the terminal. */
/**
 * Tries the app without touching anything real: runs the build with fake data (scripts/fake/main.mjs) and drives its
 * window over the Chrome DevTools Protocol. `pnpm try help` lists the commands; the skill probar-revelado explains them.
 */
import { execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const HELP = `pnpm try <command>
  start [--empty] [--no-quotes] [--no-build]   build and open the app with fake data (--empty: never configured)
  shot <name> [--theme dark|light|both]        screenshot(s); prints their paths (default: both)
  text [selector]                              what the window says, and its controls
  click <label> [--double] [--nth n]           click a control by its text, aria-label or title
  fill <label> <value>                         write in a field by its label, aria-label or placeholder
  key <key> [--meta] [--shift]                 press a key (Escape, Enter, ArrowRight, a…)
  eval <js>                                    run code in the window (await works)
  calls [service]                              what the app asked the outside for
  fail <service…|none>                         make sanity, sanity-writes, cloudinary, vercel or resend fail
  stop                                         close it and delete its data`;

const SERVICES = ['sanity', 'sanity-writes', 'cloudinary', 'vercel', 'resend'];
const root = resolve(import.meta.dirname, '..');
const main = join(root, 'scripts/fake/main.mjs');
const current = join(tmpdir(), 'revelado-fake.json');

const [command = 'help', ...rest] = process.argv.slice(2);
const VALUED = new Set(['--theme', '--nth']);
const options = {};
const args = [];

for (let i = 0; i < rest.length; i += 1) {
  if (VALUED.has(rest[i])) options[rest[i].slice(2)] = rest[(i += 1)];
  else if (rest[i].startsWith('--')) options[rest[i].slice(2)] = true;
  else args.push(rest[i]);
}

const fail = message => {
  console.error(message);
  process.exit(1);
};

/** The app started before, if its process is still that app (a process ID can be reused). */
const running = () => {
  if (!existsSync(current)) return null;

  const app = JSON.parse(readFileSync(current, 'utf8'));

  try {
    return execFileSync('ps', ['-p', String(app.pid), '-o', 'command='], { encoding: 'utf8' }).includes(app.main)
      ? app
      : null;
  } catch {
    return null;
  }
};

const required = () => running() ?? fail('The fake app is not open: pnpm try start');

/** Calls `run` with a function that sends DevTools commands to the main window. */
const withPage = async run => {
  const { port } = required();
  const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = pages.find(p => p.type === 'page' && !p.url.includes('proposal='));

  if (!page) fail('The window is not open.');

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map();
  let id = 0;

  await new Promise((done, failed) => {
    socket.onopen = done;
    socket.onerror = () => failed(new Error('DevTools did not answer'));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    const { done, failed } = pending.get(message.id) ?? {};

    if (message.error) failed?.(new Error(message.error.message));
    else done?.(message.result);
  };

  const send = (method, params = {}) =>
    new Promise((done, failed) => {
      pending.set((id += 1), { done, failed });
      socket.send(JSON.stringify({ id, method, params }));
    });
  // `replMode` allows a top-level await, but then a promise that is the result is not awaited: only for `eval`.
  const evaluate = async (expression, replMode = false) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      replMode,
    });

    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);

    return result.value;
  };

  try {
    return await run({ send, evaluate });
  } finally {
    socket.close();
  }
};

/** Runs in the window: the visible elements of `selector` whose name is the text (or else contains it). */
const FIND = `(selector, text) => {
  const squash = value => (value ?? '').replace(/\\s+/g, ' ').trim().toLowerCase();
  const wanted = squash(text);
  const visible = [...document.querySelectorAll(selector)].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length);
  const names = e => [e.getAttribute('aria-label'), e.innerText, e.title, e.placeholder, ...[...(e.labels ?? [])].map(l => l.innerText)].map(squash).filter(Boolean);
  const exact = visible.filter(e => names(e).includes(wanted));

  return exact.length ? exact : visible.filter(e => names(e).some(name => name.includes(wanted)));
}`;
const CONTROLS =
  'button, a, label, summary, input, select, textarea, [role=button], [role=menuitem], [role=option], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider]';
const FIELDS = 'input, textarea, select, [contenteditable=true]';

/** Scrolls an element into view and returns its center, or stops saying what is wrong. */
const center = async (evaluate, selector, text, nth = 1) => {
  const point = await evaluate(`(async () => {
    const found = (${FIND})(${JSON.stringify(selector)}, ${JSON.stringify(text)});
    const element = found[${Number(nth) - 1}];

    if (!element) return { error: found.length + ' found' };
    if (element.disabled) return { error: 'it is disabled' };

    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    await new Promise(done => setTimeout(done, 60));

    const { x, y, width, height } = element.getBoundingClientRect();
    const at = { x: x + width / 2, y: y + height / 2 };
    const top = document.elementFromPoint(at.x, at.y);

    if (!top || !(element.contains(top) || top.contains(element))) return { error: 'something covers it' };

    return { ...at, found: found.length };
  })()`);

  if (point.error) fail(`"${text}": ${point.error}.`);

  if (point.found > 1 && !options.nth) console.log(`(${point.found} match "${text}"; used the first, see --nth)`);

  return point;
};

const click = async (send, { x, y }, count = 1) => {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });

  for (let clickCount = 1; clickCount <= count; clickCount += 1) {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount });
    }
  }

  await wait(350);
};

/** Run in the window before a screenshot: no transitions, and the images loaded (two seconds at most). */
const STILL = `(() => {
  const style = document.createElement('style');

  style.id = 'still';
  style.textContent = '*, *::before, *::after { transition: none !important; animation-duration: 0s !important }';
  document.head.append(style);
})()`;
const IS_LIGHT = 'matchMedia("(prefers-color-scheme: light)").matches';
const IMAGES_READY = `Promise.race([
  Promise.all([...document.images].filter(i => !i.complete && i.loading !== 'lazy').map(i => i.decode().catch(() => 0))),
  new Promise(done => setTimeout(done, 2000)),
]).then(() => 0)`;

const KEYS = {
  Enter: 13,
  Escape: 27,
  Tab: 9,
  Backspace: 8,
  ArrowLeft: 37,
  ArrowUp: 38,
  ArrowRight: 39,
  ArrowDown: 40,
  ' ': 32,
};

const commands = {
  help: () => console.log(HELP),

  start: async () => {
    if (running()) fail('The fake app is already open (maybe from another session): pnpm try stop closes it.');

    if (!options['no-build']) {
      execFileSync(join(root, 'node_modules/.bin/electron-vite'), ['build'], {
        cwd: root,
        stdio: ['ignore', 'ignore', 'inherit'],
      });
    }

    if (!existsSync(join(root, 'out/main/index.js'))) fail('There is no build in out/: start without --no-build.');

    const folder = mkdtempSync(join(realpathSync(tmpdir()), 'revelado-fake-'));

    mkdirSync(join(folder, 'data'));

    if (!options.empty && !options['no-quotes']) {
      execFileSync(process.execPath, [join(root, 'scripts/seed-quotes.ts')], {
        env: { ...process.env, REVELADO_DATA_DIR: join(folder, 'data') },
        stdio: ['ignore', 'ignore', 'inherit'],
      });
    }

    const { default: electron } = await import('electron');
    const {
      ELECTRON_RENDERER_URL: _url,
      ELECTRON_RUN_AS_NODE: _node,
      REVELADO_UPDATE_URL: _feed,
      ...env
    } = process.env;
    const output = openSync(join(folder, 'app.log'), 'a');
    const app = spawn(electron, [main, '--remote-debugging-port=0', `--user-data-dir=${join(folder, 'data')}`], {
      cwd: root,
      detached: true,
      stdio: ['ignore', output, output],
      env: { ...env, REVELADO_FAKE_DIR: folder, REVELADO_FAKE_EMPTY: options.empty ? '1' : '0' },
    });

    app.unref();

    let port = null;

    for (let tries = 0; tries < 100 && !port; tries += 1) {
      await wait(150);
      [, port] =
        /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/.exec(readFileSync(join(folder, 'app.log'), 'utf8')) ?? [];

      if (app.exitCode !== null || readFileSync(join(folder, 'app.log'), 'utf8').includes('App threw an error')) {
        port = null;

        break;
      }
    }

    if (!port) {
      if (app.exitCode === null) app.kill();

      const said = readFileSync(join(folder, 'app.log'), 'utf8').slice(-3000);

      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      fail(`The app did not start:\n${said}`);
    }

    writeFileSync(current, JSON.stringify({ pid: app.pid, port, folder, main }));

    let ready = false;

    for (let tries = 0; tries < 60 && !ready; tries += 1) {
      await wait(200);
      ready = await withPage(({ evaluate }) => evaluate('Boolean(document.querySelector("nav, main, button"))')).catch(
        () => false,
      );
    }

    await wait(800);
    console.log(`Open with fake data (process ${app.pid}). Its files: ${folder}`);
  },

  shot: async () => {
    const { folder } = required();
    const theme = options.theme ?? 'both';
    const shots = join(folder, 'shots');

    if (!['dark', 'light', 'both'].includes(theme)) fail('--theme is dark, light or both.');

    mkdirSync(shots, { recursive: true });
    await withPage(async ({ send, evaluate }) => {
      const before = (await evaluate(IS_LIGHT)) ? 'light' : 'dark';

      // Transitions off while it is captured: a window in the background can catch them halfway.
      await evaluate(STILL);

      for (const name of theme === 'both' ? ['dark', 'light'] : [theme]) {
        const file = join(shots, `${(args[0] ?? 'shot').replace(/[^\w-]+/g, '-')}-${name}.png`);

        await evaluate(`window.revelado.setTheme('${name}')`);
        await evaluate(IMAGES_READY);
        await wait(350);
        writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
        console.log(file);
      }

      await evaluate(`window.revelado.setTheme('${before}').then(() => document.getElementById('still')?.remove())`);
    });
  },

  text: () =>
    withPage(async ({ evaluate }) =>
      console.log(
        await evaluate(`(() => {
          const scope = document.querySelector(${JSON.stringify(args[0] ?? 'body')});
          if (!scope) return 'Nothing matches that selector.';
          const controls = [...scope.querySelectorAll(${JSON.stringify(CONTROLS)})].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getClientRects().length);
          const name = e => (e.getAttribute('aria-label') || e.innerText || e.labels?.[0]?.innerText || e.placeholder || e.title || '').replace(/\\s+/g, ' ').trim();
          const lines = controls.map(e => (e.getAttribute('role') || e.tagName.toLowerCase()) + ': ' + name(e) + (e.value ? ' = ' + e.value : '') + (e.disabled ? ' (disabled)' : ''));
          return scope.innerText.replace(/\\n{2,}/g, '\\n') + '\\n\\n--- controls ---\\n' + [...new Set(lines)].join('\\n');
        })()`),
      ),
    ),

  click: () =>
    withPage(async ({ send, evaluate }) =>
      click(send, await center(evaluate, CONTROLS, args[0] ?? fail(HELP), options.nth), options.double ? 2 : 1),
    ),

  fill: () =>
    withPage(async ({ send, evaluate }) => {
      if (args.length < 2) fail(HELP);

      await click(send, await center(evaluate, FIELDS, args[0], options.nth));
      await evaluate('document.activeElement.select?.(), 0');

      if (args[1]) await send('Input.insertText', { text: args[1] });
      else {
        for (const type of ['keyDown', 'keyUp']) {
          await send('Input.dispatchKeyEvent', { type, key: 'Backspace', windowsVirtualKeyCode: KEYS.Backspace });
        }
      }

      await wait(200);
    }),

  key: () =>
    withPage(async ({ send }) => {
      const [key] = args;

      if (!key) fail(HELP);

      const modifiers = (options.meta ? 4 : 0) + (options.shift ? 8 : 0);
      const code = KEYS[key] ?? key.toUpperCase().charCodeAt(0);
      const text = { Enter: '\r' }[key] ?? (key.length === 1 && !options.meta ? key : undefined);

      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, modifiers, windowsVirtualKeyCode: code, text });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, modifiers, windowsVirtualKeyCode: code });
      await wait(350);
    }),

  eval: () =>
    withPage(async ({ evaluate }) =>
      console.log(JSON.stringify(await evaluate(args[0] ?? fail(HELP), true), null, 2) ?? 'undefined'),
    ),

  calls: () => {
    const file = join(required().folder, 'calls.jsonl');
    const lines = existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n') : [];

    console.log(lines.filter(line => !args[0] || JSON.parse(line).service === args[0]).join('\n') || 'No calls.');
  },

  fail: () => {
    const services = args[0] === 'none' ? [] : args;
    const unknown = services.find(service => !SERVICES.includes(service));

    if (!args.length || unknown) fail(`Use none or: ${SERVICES.join(', ')}.`);

    writeFileSync(join(required().folder, 'fail.json'), JSON.stringify(services));
    console.log(services.length ? `Failing: ${services.join(', ')}` : 'Everything works again.');
  },

  stop: async () => {
    const app = running();

    if (app) {
      process.kill(app.pid);

      for (let tries = 0; tries < 30 && running(); tries += 1) await wait(100);

      if (running()) process.kill(app.pid, 'SIGKILL');
    }

    const folder = app?.folder ?? (existsSync(current) ? JSON.parse(readFileSync(current, 'utf8')).folder : null);

    // Only ever a folder that `start` made.
    if (folder?.startsWith(join(realpathSync(tmpdir()), 'revelado-fake-'))) {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }

    rmSync(current, { force: true });
    console.log('Closed, and its data deleted.');
  },
};

if (!commands[command]) fail(HELP);

try {
  await commands[command]();
} catch (error) {
  fail(error.message);
}
