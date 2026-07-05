import { hooks, type FormField } from '@voiceform/core';

/**
 * Form templates — starting points for the "New form" gallery. Plugins add
 * their own via the `forms.templates` filter.
 */
export interface FormTemplate {
  id: string;
  name: string;
  description: string;
  fields: FormField[];
  welcomeMessage?: string;
}

const TEMPLATES: FormTemplate[] = [
  {
    id: 'blank',
    name: 'Blank',
    description: 'Start from nothing.',
    fields: [],
  },
  {
    id: 'contact',
    name: 'Contact',
    description: 'Name, email, topic, and message — the classic.',
    fields: [
      { id: 'full_name', label: 'What is your full name', type: 'text', required: true },
      { id: 'email', label: 'Email address', type: 'email', required: true },
      { id: 'topic', label: 'What is this about', type: 'select', required: true, options: ['Support', 'Sales', 'Partnership', 'Feedback'] },
      { id: 'message', label: 'Tell me about your request', type: 'textarea', required: true, aiHint: 'Encourage a sentence or two, not just one word.' },
    ],
  },
  {
    id: 'lead-gen',
    name: 'Lead generation',
    description: 'Qualify prospects: company, size, budget, timeline.',
    fields: [
      { id: 'full_name', label: 'Your name', type: 'text', required: true },
      { id: 'work_email', label: 'Work email', type: 'email', required: true },
      { id: 'company', label: 'Company name', type: 'text', required: true },
      { id: 'company_size', label: 'How many people work there', type: 'select', required: true, options: ['Just me', '2–10', '11–50', '51–200', '200+'] },
      { id: 'budget', label: 'Do you have a budget in mind', type: 'select', required: false, options: ['Under $1k', '$1k–$10k', '$10k–$50k', '$50k+', 'Not sure yet'] },
      { id: 'timeline', label: 'When do you want to start', type: 'select', required: true, options: ['Right away', 'This quarter', 'This year', 'Just researching'] },
      { id: 'source', label: 'How did you hear about us', type: 'hidden', required: false },
    ],
  },
  {
    id: 'survey',
    name: 'Customer survey',
    description: 'Satisfaction rating, NPS-style follow-ups, conditional detail.',
    fields: [
      { id: 'intro', label: "Thanks for taking a minute — this is quick, I promise.", type: 'statement', required: false },
      { id: 'satisfaction', label: 'How satisfied are you with us overall', type: 'rating', required: true, validation: { max: 5 } },
      { id: 'recommend', label: 'Would you recommend us to a friend', type: 'yesno', required: true },
      { id: 'what_went_wrong', label: 'Sorry to hear that — what could we do better', type: 'textarea', required: true, showIf: { field: 'recommend', op: 'equals', value: 'No' } },
      { id: 'highlight', label: 'What do you like most', type: 'textarea', required: false, showIf: { field: 'recommend', op: 'equals', value: 'Yes' } },
    ],
  },
  {
    id: 'job-application',
    name: 'Job application',
    description: 'Candidate basics, links, availability, and a pitch.',
    fields: [
      { id: 'about', label: 'Basics first.', type: 'section', required: false },
      { id: 'full_name', label: 'Your full name', type: 'text', required: true },
      { id: 'email', label: 'Email address', type: 'email', required: true },
      { id: 'phone', label: 'Phone number', type: 'phone', required: false },
      { id: 'links', label: 'Your work.', type: 'section', required: false },
      { id: 'portfolio', label: 'Portfolio or LinkedIn URL', type: 'url', required: true },
      { id: 'experience_years', label: 'Years of relevant experience', type: 'number', required: true, validation: { min: 0, max: 60 } },
      { id: 'start_date', label: 'When could you start', type: 'date', required: true },
      { id: 'pitch', label: 'Why are you a great fit', type: 'textarea', required: true, aiHint: 'Encourage specifics: projects, outcomes, numbers.' },
    ],
  },
  {
    id: 'feedback',
    name: 'Product feedback',
    description: 'Category, severity, description — bug reports welcome.',
    fields: [
      { id: 'kind', label: 'Is this a bug, an idea, or something else', type: 'radio', required: true, options: ['Bug', 'Feature idea', 'Question', 'Other'] },
      { id: 'severity', label: 'How badly is this affecting you', type: 'select', required: true, options: ['Blocking me completely', 'Annoying but workable', 'Minor'], showIf: { field: 'kind', op: 'equals', value: 'Bug' } },
      { id: 'details', label: 'Tell me what happened', type: 'textarea', required: true },
      { id: 'email', label: 'Email, if you want updates', type: 'email', required: false },
    ],
  },
  {
    id: 'booking',
    name: 'Booking request',
    description: 'Service, date, party size, contact details.',
    fields: [
      { id: 'service', label: 'What would you like to book', type: 'text', required: true },
      { id: 'date', label: 'What date works for you', type: 'date', required: true },
      { id: 'party_size', label: 'How many people', type: 'number', required: true, validation: { min: 1, max: 100 } },
      { id: 'full_name', label: 'Name for the booking', type: 'text', required: true },
      { id: 'phone', label: 'Phone number', type: 'phone', required: true },
      { id: 'notes', label: 'Anything we should know', type: 'textarea', required: false },
    ],
  },
];

export async function formTemplates(): Promise<FormTemplate[]> {
  return hooks.applyFilters<FormTemplate[]>('forms.templates', [...TEMPLATES]);
}

/** Field-type descriptors for the admin's builder; pluggable via filter. */
export interface FieldTypeInfo {
  id: string;
  label: string;
  group: 'Inputs' | 'Choices' | 'Structure' | string;
  hasOptions?: boolean;
}

const FIELD_TYPES: FieldTypeInfo[] = [
  { id: 'text', label: 'Text', group: 'Inputs' },
  { id: 'textarea', label: 'Long text', group: 'Inputs' },
  { id: 'email', label: 'Email', group: 'Inputs' },
  { id: 'phone', label: 'Phone', group: 'Inputs' },
  { id: 'number', label: 'Number', group: 'Inputs' },
  { id: 'date', label: 'Date', group: 'Inputs' },
  { id: 'url', label: 'Website / URL', group: 'Inputs' },
  { id: 'select', label: 'Dropdown', group: 'Choices', hasOptions: true },
  { id: 'radio', label: 'Single choice', group: 'Choices', hasOptions: true },
  { id: 'checkbox', label: 'Multiple choice', group: 'Choices', hasOptions: true },
  { id: 'yesno', label: 'Yes / No', group: 'Choices' },
  { id: 'rating', label: 'Rating (stars)', group: 'Choices' },
  { id: 'section', label: 'Section break', group: 'Structure' },
  { id: 'statement', label: 'Statement (AI says this)', group: 'Structure' },
  { id: 'hidden', label: 'Hidden (prefilled)', group: 'Structure' },
];

export async function fieldTypes(): Promise<FieldTypeInfo[]> {
  return hooks.applyFilters<FieldTypeInfo[]>('fields.types', [...FIELD_TYPES]);
}
