import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  conditionHolds,
  isFieldVisible,
  isFormComplete,
  formProgress,
  validateFieldValue,
  applyFieldMapping,
} from '../dist/index.js';

const field = (over = {}) => ({ id: 'f', label: 'F', type: 'text', required: true, ...over });
const form = (fields) => ({
  id: 't', name: 'T', fields, theme: {},
  settings: { inputMode: 'both', welcomeMessage: '', completionMessage: '', voice: { rate: 1, pitch: 1 }, destinations: { database: true } },
  createdAt: '', updatedAt: '',
});

test('conditionHolds covers every operator', () => {
  const values = { topic: 'Sales', tags: ['a', 'b'], empty: '' };
  assert.equal(conditionHolds({ field: 'topic', op: 'equals', value: 'sales' }, values), true);
  assert.equal(conditionHolds({ field: 'topic', op: 'not-equals', value: 'support' }, values), true);
  assert.equal(conditionHolds({ field: 'tags', op: 'contains', value: 'b' }, values), true);
  assert.equal(conditionHolds({ field: 'topic', op: 'filled' }, values), true);
  assert.equal(conditionHolds({ field: 'empty', op: 'empty' }, values), true);
  assert.equal(conditionHolds({ field: 'missing', op: 'filled' }, values), false);
});

test('hidden-by-condition required fields never block completion', () => {
  const f = form([
    field({ id: 'recommend', type: 'yesno' }),
    field({ id: 'why', showIf: { field: 'recommend', op: 'equals', value: 'No' } }),
  ]);
  assert.equal(isFormComplete(f, { recommend: 'Yes' }), true);
  assert.equal(isFormComplete(f, { recommend: 'No' }), false);
  assert.equal(isFormComplete(f, { recommend: 'No', why: 'slow' }), true);
});

test('validation rules: rating range, url shape, length, pattern', () => {
  assert.equal(validateFieldValue(field({ type: 'rating' }), 3), null);
  assert.notEqual(validateFieldValue(field({ type: 'rating' }), 9), null);
  assert.equal(validateFieldValue(field({ type: 'url' }), 'https://x.dev'), null);
  assert.notEqual(validateFieldValue(field({ type: 'url' }), 'not a url'), null);
  assert.notEqual(validateFieldValue(field({ validation: { min: 5 } }), 'hi'), null);
  assert.equal(validateFieldValue(field({ validation: { pattern: '^[A-Z]+$' } }), 'ABC'), null);
  assert.equal(
    validateFieldValue(field({ validation: { pattern: '^\\d+$', message: 'digits!' } }), 'x'),
    'digits!'
  );
});

test('progress counts only visible, askable fields', () => {
  const f = form([
    field({ id: 'a' }),
    field({ id: 'hidden1', type: 'hidden' }),
    field({ id: 's', type: 'section' }),
    field({ id: 'b', showIf: { field: 'a', op: 'filled' } }),
  ]);
  assert.deepEqual(formProgress(f, {}), [0, 1]); // b invisible until a filled
  assert.deepEqual(formProgress(f, { a: 'x' }), [1, 2]);
});

test('applyFieldMapping renames keys and survives bad JSON', () => {
  assert.deepEqual(applyFieldMapping({ a: 1, b: 2 }, '{"a":"Alpha"}'), { Alpha: 1, b: 2 });
  assert.deepEqual(applyFieldMapping({ a: 1 }, 'not json'), { a: 1 });
  assert.deepEqual(applyFieldMapping({ a: 1 }, undefined), { a: 1 });
});
