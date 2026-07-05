import { createHmac } from 'node:crypto';
import nodemailer from 'nodemailer';
import {
  applyFieldMapping,
  hooks,
  type DeliveryContext,
  type DestinationEntry,
} from '@voiceform/core';

/**
 * Built-in destinations. Everything here is "just a provider" — plugins add
 * more via the `destinations.providers` filter, and the delivery engine
 * treats them all identically (including retries and the delivery log).
 */

const MAPPING_FIELD = {
  key: 'mapping',
  label: 'Field mapping (JSON, optional)',
  type: 'text' as const,
  placeholder: '{"full_name": "Name", "email": "Email"}',
  hint: 'Rename fields for this destination: {"form_field_id": "Destination name"}. Unmapped fields keep their ids.',
};

function submissionLines(ctx: DeliveryContext): string {
  const mapped = applyFieldMapping(ctx.submission.values, ctx.config.mapping);
  return Object.entries(mapped)
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v ?? '')}`)
    .join('\n');
}

const BUILTINS: DestinationEntry[] = [
  {
    info: {
      id: 'database',
      name: 'Database',
      vendor: 'Built-in',
      description: "Every submission is stored in Voiceform's own database and shown under Submissions. Always on — it's your source of truth.",
      badges: ['Free', 'Always on'],
      configFields: [],
      alwaysOn: true,
    },
    // No deliver(): the API route saves to the database before the engine runs.
  },
  {
    info: {
      id: 'webhook',
      name: 'Webhook',
      vendor: 'Built-in',
      description: 'POST each submission as JSON to any URL — the universal adapter for Zapier, Make, n8n, or your own backend. Optionally signed with HMAC-SHA256.',
      badges: ['Free', 'Universal'],
      configFields: [
        { key: 'url', label: 'URL', type: 'url', required: true, placeholder: 'https://example.com/hooks/voiceform' },
        { key: 'secret', label: 'Signing secret', type: 'password', hint: 'When set, requests carry an X-Voiceform-Signature: sha256=<hmac> header computed over the raw body.' },
        MAPPING_FIELD,
      ],
    },
    async deliver(ctx) {
      const body = JSON.stringify({
        event: 'submission.created',
        form: { id: ctx.form.id, name: ctx.form.name },
        submission: {
          ...ctx.submission,
          values: applyFieldMapping(ctx.submission.values, ctx.config.mapping),
        },
      });
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (ctx.config.secret) {
        headers['X-Voiceform-Signature'] =
          'sha256=' + createHmac('sha256', ctx.config.secret).update(body).digest('hex');
      }
      const res = await fetch(ctx.config.url, { method: 'POST', headers, body });
      if (!res.ok) throw new Error(`Webhook responded ${res.status}`);
    },
  },
  {
    info: {
      id: 'email-smtp',
      name: 'Email (SMTP)',
      vendor: 'Built-in',
      description: 'Send a notification email through any SMTP server — your own, Gmail, Mailgun, SES SMTP…',
      badges: ['Email'],
      configFields: [
        { key: 'to', label: 'Send to', type: 'text', required: true, placeholder: 'you@example.com' },
        { key: 'host', label: 'SMTP host', type: 'text', required: true, placeholder: 'smtp.example.com' },
        { key: 'port', label: 'Port', type: 'text', placeholder: '587' },
        { key: 'user', label: 'Username', type: 'text' },
        { key: 'pass', label: 'Password', type: 'password' },
        { key: 'from', label: 'From address', type: 'text', placeholder: 'voiceform@yourdomain.com' },
      ],
    },
    async deliver(ctx) {
      const transport = nodemailer.createTransport({
        host: ctx.config.host,
        port: Number(ctx.config.port || 587),
        secure: Number(ctx.config.port) === 465,
        auth: ctx.config.user ? { user: ctx.config.user, pass: ctx.config.pass } : undefined,
      });
      await transport.sendMail({
        from: ctx.config.from || ctx.config.user,
        to: ctx.config.to,
        subject: `New submission: ${ctx.form.name}`,
        text: submissionLines(ctx),
        html: emailHtml(ctx),
      });
    },
  },
  {
    info: {
      id: 'email-resend',
      name: 'Email (Resend)',
      vendor: 'Resend',
      description: 'Deliver notification emails through the Resend API — one key, no SMTP.',
      badges: ['Email', 'API key'],
      configFields: [
        { key: 'to', label: 'Send to', type: 'text', required: true, placeholder: 'you@example.com' },
        { key: 'apiKey', label: 'API key', type: 'password', required: true },
        { key: 'from', label: 'From address', type: 'text', required: true, placeholder: 'Voiceform <forms@yourdomain.com>' },
      ],
      docsUrl: 'https://resend.com/docs',
    },
    async deliver(ctx) {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${ctx.config.apiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: ctx.config.from,
          to: [ctx.config.to],
          subject: `New submission: ${ctx.form.name}`,
          text: submissionLines(ctx),
          html: emailHtml(ctx),
        }),
      });
      if (!res.ok) throw new Error(`Resend responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
  },
  {
    info: {
      id: 'email-plugin',
      name: 'Email (via plugin)',
      vendor: 'Built-in',
      description: "Fires the email.send hook so a mail plugin (SES, Postmark, your own) does the delivery. Without one installed, it's a no-op that logs.",
      badges: ['Free', 'Hook'],
      configFields: [
        { key: 'to', label: 'Send to', type: 'text', required: true, placeholder: 'you@example.com' },
      ],
    },
    async deliver(ctx) {
      await hooks.doAction('email.send', {
        to: ctx.config.to,
        subject: `New submission: ${ctx.form.name}`,
        text: submissionLines(ctx),
        submission: ctx.submission,
        form: ctx.form,
      });
    },
  },
  {
    info: {
      id: 'slack',
      name: 'Slack',
      vendor: 'Slack',
      description: 'Post each submission to a Slack channel via an incoming webhook.',
      badges: ['Notification'],
      configFields: [
        { key: 'webhookUrl', label: 'Incoming webhook URL', type: 'url', required: true, placeholder: 'https://hooks.slack.com/services/…' },
      ],
      docsUrl: 'https://api.slack.com/messaging/webhooks',
    },
    async deliver(ctx) {
      const res = await fetch(ctx.config.webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          text: `*New submission — ${ctx.form.name}*\n${submissionLines(ctx)}`,
        }),
      });
      if (!res.ok) throw new Error(`Slack responded ${res.status}`);
    },
  },
  {
    info: {
      id: 'discord',
      name: 'Discord',
      vendor: 'Discord',
      description: 'Post each submission to a Discord channel via a channel webhook.',
      badges: ['Notification'],
      configFields: [
        { key: 'webhookUrl', label: 'Channel webhook URL', type: 'url', required: true, placeholder: 'https://discord.com/api/webhooks/…' },
      ],
      docsUrl: 'https://support.discord.com/hc/en-us/articles/228383668',
    },
    async deliver(ctx) {
      const res = await fetch(ctx.config.webhookUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          content: `**New submission — ${ctx.form.name}**\n${submissionLines(ctx)}`.slice(0, 1900),
        }),
      });
      if (!res.ok && res.status !== 204) throw new Error(`Discord responded ${res.status}`);
    },
  },
  {
    info: {
      id: 'hubspot',
      name: 'HubSpot',
      vendor: 'HubSpot',
      description: 'Create a CRM contact from each submission. Map form fields to HubSpot contact properties (email maps automatically).',
      badges: ['API key', 'CRM'],
      configFields: [
        { key: 'apiKey', label: 'Private app token', type: 'password', required: true, hint: 'HubSpot → Settings → Integrations → Private apps. Needs the crm.objects.contacts.write scope.' },
        MAPPING_FIELD,
      ],
      docsUrl: 'https://developers.hubspot.com/docs/api/crm/contacts',
    },
    async deliver(ctx) {
      const properties: Record<string, string> = {};
      for (const [k, v] of Object.entries(applyFieldMapping(ctx.submission.values, ctx.config.mapping))) {
        properties[k] = Array.isArray(v) ? v.join('; ') : String(v ?? '');
      }
      const res = await fetch('https://api.hubapi.com/crm/v3/objects/contacts', {
        method: 'POST',
        headers: { authorization: `Bearer ${ctx.config.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ properties }),
      });
      // 409 = contact already exists for that email — that's a success for us.
      if (!res.ok && res.status !== 409) {
        throw new Error(`HubSpot responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
      }
    },
  },
  {
    info: {
      id: 'pipedrive',
      name: 'Pipedrive',
      vendor: 'Pipedrive',
      description: 'Create a person for each submission (name/email/phone detected from your field types) with the full answers attached as a note.',
      badges: ['API key', 'CRM'],
      configFields: [
        { key: 'domain', label: 'Company domain', type: 'text', required: true, placeholder: 'yourcompany', hint: 'The <domain> in https://<domain>.pipedrive.com' },
        { key: 'apiToken', label: 'API token', type: 'password', required: true, hint: 'Pipedrive → Personal preferences → API.' },
      ],
      docsUrl: 'https://developers.pipedrive.com/docs/api/v1/Persons',
    },
    async deliver(ctx) {
      const values = ctx.submission.values;
      const byType = (t: string) => ctx.form.fields.find((f) => f.type === t && values[f.id]);
      const nameField =
        ctx.form.fields.find((f) => /name/i.test(f.id) && values[f.id]) ?? byType('text');
      const base = `https://${ctx.config.domain}.pipedrive.com/api/v1`;
      const person = await fetch(`${base}/persons?api_token=${encodeURIComponent(ctx.config.apiToken)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: String(nameField ? values[nameField.id] : `${ctx.form.name} submission`),
          email: byType('email') ? [String(values[byType('email')!.id])] : undefined,
          phone: byType('phone') ? [String(values[byType('phone')!.id])] : undefined,
        }),
      });
      if (!person.ok) throw new Error(`Pipedrive responded ${person.status}: ${(await person.text()).slice(0, 200)}`);
      const personId = ((await person.json()) as any)?.data?.id;
      if (personId) {
        await fetch(`${base}/notes?api_token=${encodeURIComponent(ctx.config.apiToken)}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            person_id: personId,
            content: `<b>${escapeHtml(ctx.form.name)}</b><br>${escapeHtml(submissionLines(ctx)).replace(/\n/g, '<br>')}`,
          }),
        });
      }
    },
  },
  {
    info: {
      id: 'notion',
      name: 'Notion',
      vendor: 'Notion',
      description: 'Add a page to a Notion database for each submission — the answers become the page body, so it works with any database schema.',
      badges: ['API key'],
      configFields: [
        { key: 'apiKey', label: 'Integration token', type: 'password', required: true, hint: 'notion.so/my-integrations → new internal integration, then share your database with it.' },
        { key: 'databaseId', label: 'Database ID', type: 'text', required: true, placeholder: '32-char id from the database URL' },
        { key: 'titleProperty', label: 'Title property name', type: 'text', placeholder: 'Name' },
      ],
      docsUrl: 'https://developers.notion.com/reference/post-page',
    },
    async deliver(ctx) {
      const mapped = applyFieldMapping(ctx.submission.values, ctx.config.mapping);
      const children = Object.entries(mapped).map(([k, v]) => ({
        object: 'block',
        type: 'paragraph',
        paragraph: {
          rich_text: [
            { type: 'text', text: { content: `${k}: ` }, annotations: { bold: true } },
            { type: 'text', text: { content: (Array.isArray(v) ? v.join(', ') : String(v ?? '')).slice(0, 1900) } },
          ],
        },
      }));
      const res = await fetch('https://api.notion.com/v1/pages', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${ctx.config.apiKey}`,
          'content-type': 'application/json',
          'Notion-Version': '2022-06-28',
        },
        body: JSON.stringify({
          parent: { database_id: ctx.config.databaseId },
          properties: {
            [ctx.config.titleProperty || 'Name']: {
              title: [{ text: { content: `${ctx.form.name} — ${ctx.submission.createdAt.slice(0, 16).replace('T', ' ')}` } }],
            },
          },
          children,
        }),
      });
      if (!res.ok) throw new Error(`Notion responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
  },
  {
    info: {
      id: 'airtable',
      name: 'Airtable',
      vendor: 'Airtable',
      description: 'Append each submission as a record in an Airtable table. Use field mapping to match your column names.',
      badges: ['API key', 'Spreadsheet'],
      configFields: [
        { key: 'apiKey', label: 'Personal access token', type: 'password', required: true },
        { key: 'baseId', label: 'Base ID', type: 'text', required: true, placeholder: 'appXXXXXXXXXXXXXX' },
        { key: 'table', label: 'Table name', type: 'text', required: true, placeholder: 'Submissions' },
        MAPPING_FIELD,
      ],
      docsUrl: 'https://airtable.com/developers/web/api/create-records',
    },
    async deliver(ctx) {
      const fields: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(applyFieldMapping(ctx.submission.values, ctx.config.mapping))) {
        fields[k] = Array.isArray(v) ? v.join(', ') : v;
      }
      const res = await fetch(
        `https://api.airtable.com/v0/${encodeURIComponent(ctx.config.baseId)}/${encodeURIComponent(ctx.config.table)}`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${ctx.config.apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ records: [{ fields }], typecast: true }),
        }
      );
      if (!res.ok) throw new Error(`Airtable responded ${res.status}: ${(await res.text()).slice(0, 200)}`);
    },
  },
];

/** Simple branded notification email. */
function emailHtml(ctx: DeliveryContext): string {
  const mapped = applyFieldMapping(ctx.submission.values, ctx.config.mapping);
  const rows = Object.entries(mapped)
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 14px 6px 0;color:#666;vertical-align:top">${escapeHtml(k)}</td><td style="padding:6px 0">${escapeHtml(Array.isArray(v) ? v.join(', ') : String(v ?? ''))}</td></tr>`
    )
    .join('');
  return `<div style="font-family:system-ui,sans-serif;max-width:560px">
  <h2 style="margin:0 0 4px">New submission</h2>
  <p style="margin:0 0 16px;color:#666">${escapeHtml(ctx.form.name)}</p>
  <table style="border-collapse:collapse;font-size:14px">${rows}</table>
  <p style="margin-top:20px;font-size:12px;color:#999">Sent by Voiceform</p>
</div>`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export async function destinationProviders(): Promise<DestinationEntry[]> {
  return hooks.applyFilters<DestinationEntry[]>('destinations.providers', [...BUILTINS]);
}

export async function getDestinationProvider(id: string): Promise<DestinationEntry | undefined> {
  return (await destinationProviders()).find((p) => p.info.id === id);
}
