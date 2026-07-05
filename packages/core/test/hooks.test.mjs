import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HookRegistry } from '../dist/index.js';

test('filters pipe in priority order', async () => {
  const h = new HookRegistry();
  h.addFilter('x', (v) => v + 'b', 20);
  h.addFilter('x', (v) => v + 'a', 10);
  assert.equal(await h.applyFilters('x', ''), 'ab');
});

test('removeOwner unhooks everything a plugin registered', async () => {
  const h = new HookRegistry();
  const scoped = h.scopedTo('my-plugin');
  let calls = 0;
  scoped.addAction('evt', () => calls++);
  scoped.addFilter('val', (v) => v + 1);
  await h.doAction('evt');
  assert.equal(await h.applyFilters('val', 0), 1);
  h.removeOwner('my-plugin');
  await h.doAction('evt');
  assert.equal(await h.applyFilters('val', 0), 0);
  assert.equal(calls, 1);
});

test('unscoped registrations survive removeOwner', async () => {
  const h = new HookRegistry();
  h.addFilter('val', (v) => v + 'core');
  h.scopedTo('p').addFilter('val', (v) => v + '+plugin');
  h.removeOwner('p');
  assert.equal(await h.applyFilters('val', ''), 'core');
});
