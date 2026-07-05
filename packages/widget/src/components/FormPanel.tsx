import {
  formProgress,
  isFormComplete,
  isFieldVisible,
  ratingMax,
  validateFieldValue,
  type FormField,
  type FormTheme,
  type VoiceForm,
} from '@voiceform/core';

interface Props {
  form: VoiceForm;
  tokens: FormTheme;
  values: Record<string, unknown>;
  recentFields: Set<string>;
  done: boolean;
  onEdit: (fieldId: string, value: unknown) => void;
  onSubmit: () => void;
  onHoneypot?: (value: string) => void;
}

/**
 * The left half of the split screen: a live view of the real form. Fields
 * fill in (with a glow) as the AI extracts answers, and remain directly
 * editable — the visitor is always in control of the final values.
 * Conditional fields appear/disappear as answers change.
 */
export function FormPanel({ form, tokens, values, recentFields, done, onEdit, onSubmit, onHoneypot }: Props) {
  const requiredFilled = isFormComplete(form, values);
  const [answered, total] = formProgress(form, values);

  return (
    <div className="vf-form-panel">
      <header className={`vf-form-header ${tokens.logoPosition === 'center' ? 'vf-header-center' : ''}`}>
        {tokens.logoUrl && (
          <img
            src={tokens.logoUrl}
            alt=""
            className="vf-logo"
            style={tokens.logoSize ? { height: tokens.logoSize } : undefined}
          />
        )}
        <h1>{form.name}</h1>
        {form.description && <p>{form.description}</p>}
        {total > 3 && (
          <div className="vf-progress" role="progressbar" aria-valuenow={answered} aria-valuemax={total}>
            <span style={{ width: `${total ? Math.round((answered / total) * 100) : 0}%` }} />
          </div>
        )}
      </header>

      <div className="vf-fields">
        {form.fields.map((field) => {
          if (field.type === 'hidden' || field.type === 'statement') return null;
          if (!isFieldVisible(field, values)) return null;
          if (field.type === 'section') {
            return (
              <div key={field.id} className="vf-section">
                <h2>{field.label}</h2>
              </div>
            );
          }
          return (
            <Field
              key={field.id}
              field={field}
              value={values[field.id]}
              recent={recentFields.has(field.id)}
              disabled={done}
              onEdit={onEdit}
            />
          );
        })}
      </div>

      {/* Spam honeypot: visually hidden, ignored by humans and screen readers. */}
      <input
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="vf-hp"
        onChange={(e) => onHoneypot?.(e.target.value)}
      />

      <footer className="vf-form-footer">
        {done ? (
          <div className="vf-submitted">✓ Submitted — thank you!</div>
        ) : (
          <button className="vf-submit" disabled={!requiredFilled} onClick={onSubmit}>
            Submit
          </button>
        )}
        {tokens.poweredBy !== false && (
          <p className="vf-powered">
            Powered by <a href="https://github.com" target="_blank" rel="noreferrer">Voiceform</a>
          </p>
        )}
      </footer>
    </div>
  );
}

function Field({
  field,
  value,
  recent,
  disabled,
  onEdit,
}: {
  field: FormField;
  value: unknown;
  recent: boolean;
  disabled: boolean;
  onEdit: (fieldId: string, value: unknown) => void;
}) {
  const filled =
    value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && value.length === 0);
  const invalid = filled ? validateFieldValue(field, value) : null;

  return (
    <div className={`vf-field ${recent ? 'vf-recent' : ''} ${filled ? 'vf-filled' : ''}`}>
      <label>
        {field.label}
        {field.required && <span className="vf-req"> *</span>}
      </label>
      <FieldInput field={field} value={value} disabled={disabled} onEdit={onEdit} />
      {invalid && <p className="vf-field-error">{invalid}</p>}
    </div>
  );
}

function FieldInput({
  field,
  value,
  disabled,
  onEdit,
}: {
  field: FormField;
  value: unknown;
  disabled: boolean;
  onEdit: (fieldId: string, value: unknown) => void;
}) {
  const common = { disabled, placeholder: field.placeholder };

  switch (field.type) {
    case 'textarea':
      return (
        <textarea
          {...common}
          rows={3}
          value={String(value ?? '')}
          onChange={(e) => onEdit(field.id, e.target.value)}
        />
      );
    case 'select':
      return (
        <select
          disabled={disabled}
          value={String(value ?? '')}
          onChange={(e) => onEdit(field.id, e.target.value)}
        >
          <option value="">—</option>
          {(field.options ?? []).map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case 'radio':
      return (
        <div className="vf-choices">
          {(field.options ?? []).map((o) => (
            <label key={o} className={`vf-choice ${value === o ? 'vf-choice-on' : ''}`}>
              <input
                type="radio"
                name={field.id}
                disabled={disabled}
                checked={value === o}
                onChange={() => onEdit(field.id, o)}
              />
              {o}
            </label>
          ))}
        </div>
      );
    case 'checkbox': {
      const selected: string[] = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="vf-choices">
          {(field.options ?? []).map((o) => (
            <label key={o} className={`vf-choice ${selected.includes(o) ? 'vf-choice-on' : ''}`}>
              <input
                type="checkbox"
                disabled={disabled}
                checked={selected.includes(o)}
                onChange={(e) =>
                  onEdit(
                    field.id,
                    e.target.checked ? [...selected, o] : selected.filter((s) => s !== o)
                  )
                }
              />
              {o}
            </label>
          ))}
        </div>
      );
    }
    case 'rating': {
      const max = ratingMax(field);
      const current = Number(value ?? 0);
      return (
        <div className="vf-rating" role="radiogroup" aria-label={field.label}>
          {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              disabled={disabled}
              className={`vf-star ${current >= n ? 'vf-star-on' : ''}`}
              aria-label={`${n} of ${max}`}
              onClick={() => onEdit(field.id, n)}
            >
              ★
            </button>
          ))}
        </div>
      );
    }
    case 'yesno':
      return (
        <div className="vf-choices">
          {['Yes', 'No'].map((o) => (
            <label key={o} className={`vf-choice ${value === o ? 'vf-choice-on' : ''}`}>
              <input
                type="radio"
                name={field.id}
                disabled={disabled}
                checked={value === o}
                onChange={() => onEdit(field.id, o)}
              />
              {o}
            </label>
          ))}
        </div>
      );
    default:
      return (
        <input
          {...common}
          type={
            field.type === 'number' ? 'number'
            : field.type === 'date' ? 'date'
            : field.type === 'url' ? 'url'
            : 'text'
          }
          value={String(value ?? '')}
          onChange={(e) =>
            onEdit(field.id, field.type === 'number' ? Number(e.target.value) : e.target.value)
          }
        />
      );
  }
}
