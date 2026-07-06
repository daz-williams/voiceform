import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as ui from '../ui.js';

/**
 * The global modal — Voiceform admin NEVER uses native confirm()/prompt()/
 * alert(). One provider at the root; any component gets promise-based dialogs:
 *
 *   const { confirmModal, promptModal } = useModal();
 *   if (!(await confirmModal({ title: 'Delete form', message: '…', danger: true }))) return;
 *   const pw = await promptModal({ title: 'Reset password', input: { placeholder: '…' } });
 */

export interface ModalOptions {
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Styles the confirm button as destructive. */
  danger?: boolean;
  /** promptModal only: the text input. */
  input?: { placeholder?: string; initial?: string; type?: string };
}

interface ActiveModal extends ModalOptions {
  withInput: boolean;
  resolve: (value: string | boolean | null) => void;
}

interface ModalApi {
  confirmModal: (opts: ModalOptions) => Promise<boolean>;
  promptModal: (opts: ModalOptions) => Promise<string | null>;
}

const ModalContext = createContext<ModalApi | null>(null);

export function useModal(): ModalApi {
  const api = useContext(ModalContext);
  if (!api) throw new Error('useModal must be used inside <ModalProvider>');
  return api;
}

export function ModalProvider({ children }: { children: ReactNode }) {
  const [modal, setModal] = useState<ActiveModal | null>(null);

  const api: ModalApi = {
    confirmModal: (opts) =>
      new Promise((resolve) =>
        setModal({ ...opts, withInput: false, resolve: (v) => resolve(Boolean(v)) })
      ),
    promptModal: (opts) =>
      new Promise((resolve) =>
        setModal({ ...opts, withInput: true, resolve: (v) => resolve(v === false ? null : (v as string | null)) })
      ),
  };

  function close(value: string | boolean | null) {
    modal?.resolve(value);
    setModal(null);
  }

  return (
    <ModalContext.Provider value={api}>
      {children}
      {modal && <ModalCard key={modal.title + String(Date.now())} modal={modal} onClose={close} />}
    </ModalContext.Provider>
  );
}

function ModalCard({
  modal,
  onClose,
}: {
  modal: ActiveModal;
  onClose: (value: string | boolean | null) => void;
}) {
  const [value, setValue] = useState(modal.input?.initial ?? '');
  const confirmRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (modal.withInput ? inputRef : confirmRef).current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose(modal.withInput ? null : false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submit() {
    onClose(modal.withInput ? value : true);
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={() => onClose(modal.withInput ? null : false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modal.title}
        className="w-full max-w-[420px] rounded-xl border border-line bg-surface p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-1.5 text-[16px] font-bold">{modal.title}</h2>
        {modal.message && <p className={ui.cx(ui.muted, 'mb-4 text-[13px] leading-relaxed')}>{modal.message}</p>}
        {modal.withInput && (
          <input
            ref={inputRef}
            className={ui.cx(ui.field, 'mb-4 w-full')}
            type={modal.input?.type ?? 'text'}
            placeholder={modal.input?.placeholder}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        )}
        <div className="flex justify-end gap-2">
          <button className={ui.btn} onClick={() => onClose(modal.withInput ? null : false)}>
            {modal.cancelLabel ?? 'Cancel'}
          </button>
          <button
            ref={confirmRef}
            className={ui.cx(
              ui.btn,
              modal.danger
                ? 'border-danger! bg-danger! text-white! hover:brightness-110'
                : ui.btnPrimary,
            )}
            onClick={submit}
          >
            {modal.confirmLabel ?? 'Confirm'}
          </button>
        </div>
      </div>
    </div>
  );
}
