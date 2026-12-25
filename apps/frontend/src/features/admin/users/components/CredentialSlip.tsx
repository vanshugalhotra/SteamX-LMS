/** Shows a new password once, with copy, print and download for handing it to one person. */
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useNativeDialog } from '@/components/ui/use-native-dialog';
import {
  drawSlip,
  getSlipFileName,
  getSlipText,
  type CredentialSlipData,
} from '../model/credential-slip';

const PRINT_CLEANUP_MS = 60_000;

async function copySlip(data: CredentialSlipData) {
  try {
    await navigator.clipboard.writeText(getSlipText(data));
    toast.success('Login details copied');
  } catch {
    toast.error('Could not copy. Select the details and copy them manually.');
  }
}

function downloadSlip(data: CredentialSlipData) {
  const canvas = drawSlip(data);
  if (!canvas) {
    toast.error('Could not create the slip in this browser.');
    return;
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = getSlipFileName(data.steamxId);
    link.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}

/** Prints only the slip image from a hidden frame, so the rest of the page is not printed. */
function printSlip(data: CredentialSlipData) {
  const canvas = drawSlip(data);
  if (!canvas) {
    toast.error('Could not create the slip in this browser.');
    return;
  }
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
}

interface CredentialSlipProps {
  data: CredentialSlipData;
  onDone: () => void;
}

export function CredentialSlip({ data, onDone }: CredentialSlipProps) {
  return (
    <div>
      <p className="text-sm text-gray-600">
        This password is shown only once. Share it with {data.name} now; they will set their own
        password at first sign-in.
      </p>
      <dl className="mt-4 space-y-3 rounded-xl border border-dashed border-gray-300 bg-gray-50 p-4">
        <div>
          <dt className="text-xs text-gray-600">SteamX ID</dt>
          <dd className="font-mono text-base font-semibold break-all">{data.steamxId}</dd>
        </div>
        <div>
          <dt className="text-xs text-gray-600">Password</dt>
          <dd className="font-mono text-base font-semibold break-all">{data.password}</dd>
        </div>
      </dl>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            void copySlip(data);
          }}
        >
          Copy
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            printSlip(data);
          }}
        >
          Print slip
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => {
            downloadSlip(data);
          }}
        >
          Download slip
        </Button>
        <Button type="button" size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

interface CredentialSlipDialogProps {
  /** The dialog is open while data is present. */
  data: CredentialSlipData | null;
  onDone: () => void;
}

export function CredentialSlipDialog({ data, onDone }: CredentialSlipDialogProps) {
  const { dialogRef, close } = useNativeDialog(data !== null);

  return (
    <dialog
      ref={dialogRef}
      onClose={onDone}
      aria-labelledby="credential-slip-title"
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-foreground shadow-2xl backdrop:bg-ink/40"
    >
      <h2 id="credential-slip-title" className="text-lg font-semibold">
        Login details
      </h2>
      {data && (
        <div className="mt-1.5">
          {/* Done closes the dialog; onClose then calls onDone once, as Escape does. */}
          <CredentialSlip data={data} onDone={close} />
        </div>
      )}
    </dialog>
  );
}
