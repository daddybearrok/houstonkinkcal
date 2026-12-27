import test from 'node:test';
import assert from 'node:assert/strict';
import { GET } from '../app/api/health/route.ts';

test('liveness does not claim database or worker readiness', async () => {
  const response = GET();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), {
    status: 'ok', component: 'hkc-web', database: 'not-checked',
    collector: 'not-monitored'
  });
});
