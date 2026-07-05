# Connecting Voiceform to other tools

Every submission can fan out to multiple destinations — configure them per form under
**Editor → Destinations**. Failed deliveries retry twice with backoff; every outcome
lands in the delivery log at the bottom of that tab.

## Webhook payload

The **Webhook** destination POSTs JSON to your URL:

```json
{
  "event": "submission.created",
  "form": { "id": "contact", "name": "Contact Request" },
  "submission": {
    "id": "…",
    "values": { "full_name": "Ada Lovelace", "email": "ada@example.com" },
    "transcript": [ { "role": "assistant", "content": "…" } ],
    "createdAt": "2026-07-05T12:00:00.000Z"
  }
}
```

Set a **signing secret** and every request carries
`X-Voiceform-Signature: sha256=<hex>` — the HMAC-SHA256 of the raw body. Verify it:

```js
const expected = 'sha256=' + crypto.createHmac('sha256', SECRET).update(rawBody).digest('hex');
const valid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
```

Use **field mapping** (`{"form_field_id": "Your Name"}`) to rename keys for the receiver.

## Zapier

1. Create a Zap with trigger **Webhooks by Zapier → Catch Hook**.
2. Copy the hook URL into a Voiceform **Webhook** destination and press **Send test**.
3. Zapier will see the sample; map `submission values` fields to any of 6000+ apps.

## Make (Integromat)

1. Add a **Webhooks → Custom webhook** module and copy its URL.
2. Paste it into a Voiceform Webhook destination, **Send test**, then click
   "Redetermine data structure" in Make.

## n8n

1. Add a **Webhook** node (method POST), copy the production URL.
2. Paste into Voiceform, **Send test** while the workflow is listening.
3. Reference fields as `{{$json.submission.values.email}}`.

## Slack / Discord

Use the dedicated cards — each needs only an incoming-webhook URL from your workspace
or channel settings.

## Email

Three cards, pick one:
- **Email (SMTP)** — any SMTP server (Gmail app passwords, Mailgun, SES SMTP…).
- **Email (Resend)** — one API key, no SMTP.
- **Email (via plugin)** — fires the `email.send` hook for a mail plugin to handle.

## Airtable

Create a [personal access token](https://airtable.com/create/tokens) with
`data.records:write` scope, then fill in base ID (`appXXXX…`) and table name. Use
field mapping to match your column names exactly.

## Google Sheets (via Apps Script)

Native Sheets support is on the roadmap. Until then, a 5-line Apps Script works:

1. In your sheet: **Extensions → Apps Script**, paste:
   ```js
   function doPost(e) {
     const s = JSON.parse(e.postData.contents).submission;
     SpreadsheetApp.getActiveSheet().appendRow([s.createdAt, ...Object.values(s.values)]);
     return ContentService.createTextOutput('ok');
   }
   ```
2. **Deploy → New deployment → Web app**, access "Anyone".
3. Paste the deployment URL into a Voiceform Webhook destination.

## Building your own destination

Destinations are plugins:

```js
// plugins/my-destination.mjs
export default {
  name: 'my-destination',
  register({ hooks }) {
    hooks.addFilter('destinations.providers', (providers) => [
      ...providers,
      {
        info: {
          id: 'my-crm', name: 'My CRM', vendor: 'You', description: '…',
          badges: ['API key'],
          configFields: [{ key: 'apiKey', label: 'API key', type: 'password', required: true }],
        },
        async deliver({ form, submission, config }) {
          // throw on failure — the engine retries and logs
        },
      },
    ]);
  },
};
```
