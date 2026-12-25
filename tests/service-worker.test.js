const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const serviceWorkerSource = fs.readFileSync(
  path.join(__dirname, '..', 'sw.js'),
  'utf8'
);

function createServiceWorker({ match, fetch: fetchRequest }) {
  const listeners = {};
  const context = {
    self: {
      addEventListener(type, listener) {
        listeners[type] = listener;
      },
      clients: { claim() {} },
      skipWaiting() {}
    },
    caches: { match },
    fetch: fetchRequest
  };

  vm.runInNewContext(serviceWorkerSource, context);
  return listeners;
}

test('serves the cached app shell when a GET request fails offline', async () => {
  const appShell = { body: 'cached app shell' };
  const matches = [];
  const listeners = createServiceWorker({
    match: async (request) => {
      matches.push(request);
      return request === './index.html' ? appShell : undefined;
    },
    fetch: async () => {
      throw new Error('offline');
    }
  });
  let responsePromise;

  listeners.fetch({
    request: { method: 'GET', url: 'https://example.test/custom-route' },
    respondWith(response) {
      responsePromise = response;
    }
  });

  assert.equal(await responsePromise, appShell);
  assert.deepEqual(matches, [
    { method: 'GET', url: 'https://example.test/custom-route' },
    './index.html'
  ]);
});

test('does not intercept non-GET requests', () => {
  let respondWithCalled = false;
  const listeners = createServiceWorker({
    match: async () => undefined,
    fetch: async () => {
      throw new Error('fetch should not run');
    }
  });

  listeners.fetch({
    request: { method: 'POST', url: 'https://example.test/api' },
    respondWith() {
      respondWithCalled = true;
    }
  });

  assert.equal(respondWithCalled, false);
});
