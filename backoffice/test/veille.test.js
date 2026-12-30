import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.js';
import { visiterFormation } from '../src/veille.js';

test('la visite lit les dates sans rien écrire', async () => {
  let appel;
  const n = await visiterFormation(async (url, o) => { appel = { url, o }; return Response.json([{ id: 1 }, { id: 2 }]); });
  assert.equal(n, 2);
  assert.match(appel.url, /\/rpc\/sessions_ouvertes$/);
  assert.equal(appel.o.body, '{}');
});

test('une base en pause fait échouer la tâche', async () => {
  await assert.rejects(visiterFormation(async () => new Response('', { status: 540 })), /540/);
});

test('le Worker expose la tâche planifiée', () => {
  assert.equal(typeof worker.scheduled, 'function');
});
