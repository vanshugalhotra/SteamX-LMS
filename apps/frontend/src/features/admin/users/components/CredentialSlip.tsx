/** Shows a new password once, with copy, print and download for handing it to one person. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Copy, Download, KeyRound, Printer } from 'lucide-react';
import { UnsavedChangesGuard } from '@/components/form/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import {
  drawSlip,
  getSlipFileName,
  getSlipText,
  type CredentialSlipData,
} from '../model/credential-slip';

const PRINT_CLEANUP_MS = 60_000;

const SLIP_FAILED = 'Could not create the slip in this browser.';

/** Each handover returns true once the password has left the screen. */
async function copySlip(data: CredentialSlipData) {
  try {
    await navigator.clipboard.writeText(getSlipText(data));
    return true;
  } catch {
    return false;
  }
}

function downloadSlip(data: CredentialSlipData) {
  const canvas = drawSlip(data);
  if (!canvas) return false;
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getSlipFileName(data.steamxId);
    link.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
  return true;
}

/** Prints only the slip image from a hidden frame, so the rest of the page is not printed. */
function printSlip(data: CredentialSlipData) {
  const canvas = drawSlip(data);
  if (!canvas) return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  // Only a data URL goes into the markup; no user text is written as HTML.
  frame.srcdoc = `<img src="${canvas.toDataURL('image/png')}" style="width:12cm" alt="">`;
  const remove = () => {
    frame.remove();
  };
  frame.onload = () => {
    const view = frame.contentWindow;
    if (!view) {
      remove();
      return;
    }
    view.addEventListener('afterprint', remove);
    view.focus();
    view.print();
  };
  document.body.append(frame);
  window.setTimeout(remove, PRINT_CLEANUP_MS);
  return true;
}

interface CredentialSlipProps {
  data: CredentialSlipData;
  /** Extra text for the person on screen, e.g. what to do next. Not part of the printed slip. */
  note?: ReactNode;
  onDone: () => void;
  /** Shows "Done, add another" on create forms. */
  onAddAnother?: () => void;
}

export function CredentialSlip({ data, note, onDone, onAddAnother }: CredentialSlipProps) {
  const slipRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState(false);
  // Which button is waiting for "Close anyway".
  const [closing, setClosing] = useState<'done' | 'another' | null>(null);

  // Shown in the slip: it sits in a dialog, where a toast is hidden and not announced.
  const [result, setResult] = useState('');

  const finish = (next: 'done' | 'another') => {
    // Takes the guard away first: finishing can leave the page.
    flushSync(() => {
      setSaved(true);
    });
    if (next === 'another') onAddAnother?.();
    else onDone();
  };
  const requestClose = (next: 'done' | 'another') => {
    if (saved) finish(next);
    else setClosing(next);
  };

  // Stop the key press itself: browsers let a second Escape close a dialog that cancelled the first.
  useEffect(() => {
    if (saved) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The question about leaving the page is a dialog of its own and closes by itself.
      const dialog = (event.target as Element).closest('dialog');
      if (dialog && !dialog.contains(slipRef.current)) return;
      event.preventDefault();
      setClosing('done');
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [saved]);

  const markSaved = (done: boolean) => {
    if (!done) return;
    setSaved(true);
    setClosing(null);
  };

  return (
    <div ref={slipRef}>
      {/* Not mounted once saved: the router asks only the newest guard, and the page may have one. */}
      {!saved && (
        <UnsavedChangesGuard
          when
          title="Leave without saving the password?"
          description="It can’t be shown again. You would have to reset it."
          confirmLabel="Leave"
          cancelLabel="Stay"
        />
      )}
      <p className="text-sm text-neutral-600">
        This password is shown only once. Share it with {data.name} now; they will set their own
        password at first sign-in.
      </p>
      <dl className="mt-4 space-y-3 rounded-lg border border-dashed border-primary/40 bg-primary-tint/50 p-4">
        <div>
          <dt className="text-xs text-neutral-600">SteamX ID</dt>
          <dd className="font-mono text-base font-semibold break-all">{data.steamxId}</dd>
        </div>
        <div>
          <dt className="text-xs text-neutral-600">Password</dt>
          <dd className="font-mono text-base font-semibold break-all">{data.password}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            void copySlip(data).then((copied) => {
              setResult(
                copied
                  ? 'Login details copied'
                  : 'Could not copy. Select the details and copy them manually.',
              );
              markSaved(copied);
            });
          }}
        >
          <Copy aria-hidden="true" />
          Copy
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            const printed = printSlip(data);
            setResult(printed ? '' : SLIP_FAILED);
            markSaved(printed);
          }}
        >
          <Printer aria-hidden="true" />
          Print slip
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            const downloaded = downloadSlip(data);
            setResult(downloaded ? '' : SLIP_FAILED);
            markSaved(downloaded);
          }}
        >
          <Download aria-hidden="true" />
          Download slip
        </Button>
      </div>
      {note && <div className="mt-3 text-sm text-neutral-600">{note}</div>}
      {closing && (
        <Alert variant="warning" className="mt-4">
          <p>
            Close without saving the password? It can’t be shown again. You would have to reset it.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setClosing(null);
              }}
            >
              Keep open
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                finish(closing);
              }}
            >
              Close anyway
            </Button>
          </div>
        </Alert>
      )}
      <p role="status" className={result ? 'mt-3 text-sm text-neutral-600' : undefined}>
        {result}
      </p>
      <div className="mt-5 flex flex-wrap justify-end gap-3 border-t border-border pt-4 max-sm:*:flex-1">
        {onAddAnother && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              requestClose('another');
            }}
          >
            Done, add another
          </Button>
        )}
        <Button
          type="button"
          onClick={() => {
            requestClose('done');
          }}
        >
          Done
        </Button>
      </div>
    </div>
  );
}

interface CredentialSlipDialogProps {
  /** The dialog is open while data is present. */
  data: CredentialSlipData | null;
  note?: ReactNode;
  onDone: () => void;
  onAddAnother?: () => void;
}

export function CredentialSlipDialog({
  data,
  note,
  onDone,
  onAddAnother,
}: CredentialSlipDialogProps) {
  return (
    <Modal
      open={data !== null}
      size="sm"
      icon={KeyRound}
      title="Login details"
      closeButton={false}
      onClose={() => {
        // The buttons clear the data first, so only Escape still has to finish here.
        if (data) onDone();
      }}
    >
      {data && (
        <CredentialSlip data={data} note={note} onDone={onDone} onAddAnother={onAddAnother} />
      )}
    </Modal>
  );
}
