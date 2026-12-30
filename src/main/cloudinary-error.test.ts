import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CloudinaryError, ask, errorText } from './cloudinary-error.ts';

/** What `ask` throws when the SDK rejects with `rejection`. */
const thrown = async (rejection: unknown) => {
  try {
    await ask(Promise.reject(rejection));
  } catch (error) {
    assert.ok(error instanceof CloudinaryError);

    return error;
  }

  throw new Error('It did not throw');
};

test('the Admin API error keeps its reason and status', async () => {
  const error = await thrown({ request_options: {}, error: { message: 'Resource not found', http_code: 404 } });

  assert.equal(error.message, 'Resource not found');
  assert.equal(error.status, 404);
});

test('an upload error keeps its reason and status', async () => {
  const error = await thrown({ message: 'File size too large', http_code: 400, name: 'Error' });

  assert.equal(error.message, 'File size too large');
  assert.equal(error.status, 400);
});

test('a network error keeps its reason and has no status', async () => {
  const error = await thrown(new Error('getaddrinfo ENOTFOUND api.cloudinary.com'));

  assert.equal(error.message, 'getaddrinfo ENOTFOUND api.cloudinary.com');
  assert.equal(error.status, null);
});

test('an Error inside message is read too', () => {
  assert.equal(errorText({ message: new Error('aborted'), http_code: 200 }), 'aborted');
});

test('without a reason it says so, never undefined or [object Object]', () => {
  for (const nothing of [undefined, null, {}, '', { error: {} }, new Error('')]) {
    assert.equal(errorText(nothing), 'Cloudinary no dio un motivo');
  }
});

test('a call that works gives its answer', async () => {
  assert.equal(await ask(Promise.resolve(3)), 3);
});
