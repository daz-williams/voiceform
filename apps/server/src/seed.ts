import { DEFAULT_SETTINGS, DEFAULT_THEME, type VoiceForm } from '@voiceform/core';
import type { Store } from './db.js';

/**
 * "Hello Dolly" for Voiceform: a demo form created on first run so a fresh
 * install has something to click on immediately.
 */
export function seedDemoForm(store: Store): void {
  if (store.listForms().length > 0) return;

  const now = new Date().toISOString();
  const demo: VoiceForm = {
    id: 'demo-contact',
    name: 'Contact Request',
    description: 'A demo form showing what Voiceform can do. Try answering out loud!',
    fields: [
      { id: 'full_name', label: 'What is your full name', type: 'text', required: true },
      { id: 'email', label: 'Email address', type: 'email', required: true },
      {
        id: 'topic',
        label: 'What is this about',
        type: 'select',
        required: true,
        options: ['Support', 'Sales', 'Partnership', 'Feedback'],
      },
      {
        id: 'urgency',
        label: 'How urgent is it',
        type: 'radio',
        required: true,
        options: ['Low', 'Medium', 'High'],
      },
      {
        id: 'message',
        label: 'Tell me a little about your request',
        type: 'textarea',
        required: true,
        aiHint: 'Encourage a sentence or two, not just one word.',
      },
    ],
    theme: { ...DEFAULT_THEME },
    settings: { ...DEFAULT_SETTINGS, destinations: { database: true } },
    createdAt: now,
    updatedAt: now,
  };

  store.saveForm(demo);
  console.log('  Seeded demo form: "Contact Request" (demo-contact)');
}
