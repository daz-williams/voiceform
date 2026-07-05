import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScriptedProvider } from '../dist/index.js';

function makeForm(fields) {
  return {
    id: 't', name: 'T', fields, theme: {},
    settings: { inputMode: 'both', welcomeMessage: 'Hi!', completionMessage: 'Bye!', voice: { rate: 1, pitch: 1 }, destinations: { database: true } },
    createdAt: '', updatedAt: '',
  };
}

async function run(form, script) {
  const p = new ScriptedProvider();
  let values = {};
  let messages = [];
  const replies = [];
  let result = await p.converse(form, messages, values);
  messages.push({ role: 'assistant', content: result.reply });
  replies.push(result.reply);
  for (const text of script) {
    messages.push({ role: 'user', content: text });
    result = await p.converse(form, messages, values);
    values = { ...values, ...result.fieldUpdates };
    messages.push({ role: 'assistant', content: result.reply });
    replies.push(result.reply);
  }
  return { values, replies, done: result.done };
}

test('walks fields, validates, and finishes', async () => {
  const form = makeForm([
    { id: 'name', label: 'Your name', type: 'text', required: true },
    { id: 'email', label: 'Email', type: 'email', required: true },
  ]);
  const { values, done } = await run(form, ['Ada', 'ada at example dot com']);
  assert.equal(values.name, 'Ada');
  assert.equal(values.email, 'ada@example.com');
  assert.equal(done, true);
});

test('yes/no + conditional branch: No reveals the follow-up', async () => {
  const form = makeForm([
    { id: 'rec', label: 'Recommend us', type: 'yesno', required: true },
    { id: 'why', label: 'What went wrong', type: 'textarea', required: true, showIf: { field: 'rec', op: 'equals', value: 'No' } },
  ]);
  const yes = await run(form, ['absolutely']);
  assert.equal(yes.values.rec, 'Yes');
  assert.equal(yes.done, true);

  const no = await run(form, ['nah', 'too slow']);
  assert.equal(no.values.rec, 'No');
  assert.equal(no.values.why, 'too slow');
  assert.equal(no.done, true);
});

test('rating parses spoken numbers and enforces the scale', async () => {
  const form = makeForm([
    { id: 'stars', label: 'Rate us', type: 'rating', required: true, validation: { max: 5 } },
  ]);
  const { values, replies, done } = await run(form, ['eight', 'four stars']);
  assert.match(replies[1], /at most 5/i);
  assert.equal(values.stars, 4);
  assert.equal(done, true);
});

test('statements are spoken before the next question, not asked', async () => {
  const form = makeForm([
    { id: 'intro', label: 'This takes one minute.', type: 'statement', required: false },
    { id: 'name', label: 'Your name', type: 'text', required: true },
  ]);
  const { replies, done } = await run(form, ['Ada']);
  assert.match(replies[0], /This takes one minute\./);
  assert.match(replies[0], /Your name/);
  assert.equal(done, true);
});

test('fuzzy option matching still corrects near-misses', async () => {
  const form = makeForm([
    { id: 'urgency', label: 'Urgency', type: 'radio', required: true, options: ['Low', 'Medium', 'High'] },
  ]);
  const { values } = await run(form, ['Law.']);
  assert.equal(values.urgency, 'Low');
});
