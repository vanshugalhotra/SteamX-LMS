import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { Spinner } from '@/components/ui/spinner';
import { Demo, GallerySection, State, StateGrid } from './gallery-layout';

const FAKE_SAVE_MS = 1500;
type OpenDialog = 'modal' | 'confirm' | 'danger' | null;

export function FeedbackSection() {
  const [open, setOpen] = useState<OpenDialog>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      setPending(false);
      setOpen(null);
      toast.success('Aarav Sharma was removed from Grade 7 A.');
    }, FAKE_SAVE_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [pending]);

  const close = () => {
    setOpen(null);
  };

  return (
    <GallerySection
      id="feedback"
      title="Feedback"
      description="Every action gets visible feedback. Errors never show codes, but do show the request ID for support."
    >
      <Demo title="Alert" className="space-y-3">
        <Alert variant="info">
          Lessons you release today are visible to students straight away.
        </Alert>
        <Alert variant="success" title="Password reset">
          Give Diya the new password slip. It won't be shown again.
        </Alert>
        <Alert variant="warning">
          The subscription for Robotics Foundations ends on 31 March. Renew it to keep access.
        </Alert>
        <Alert
          action={
            <Button variant="secondary" size="sm">
              Retry
            </Button>
          }
        >
          We couldn't load this class. Check your connection and try again.
          <span className="mt-1 block text-xs opacity-80">Request ID 7f3c9a12-0b4e</span>
        </Alert>
      </Demo>

      <Demo title="Toast">
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={() => toast.success('Changes saved. Kabir can see the new lesson now.')}
          >
            Success toast
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              toast.error("Couldn't save changes. Try again in a moment.", {
                description: 'Request ID 7f3c9a12-0b4e',
              })
            }
          >
            Error toast
          </Button>
          <Button variant="secondary" onClick={() => toast.warning('You have unsaved changes.')}>
            Warning toast
          </Button>
          <Button variant="secondary" onClick={() => toast.info('Grading is open for Grade 8 A.')}>
            Info toast
          </Button>
        </div>
      </Demo>

      <Demo title="Modal and confirm dialog">
        <div className="flex flex-wrap gap-3">
          <Button
            variant="secondary"
            onClick={() => {
              setOpen('modal');
            }}
          >
            Open modal
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setOpen('confirm');
            }}
          >
            Open confirm dialog
          </Button>
          <Button
            variant="dangerOutline"
            onClick={() => {
              setOpen('danger');
            }}
          >
            Open danger confirm (with pending)
          </Button>
        </div>
        <Modal
          open={open === 'modal'}
          title="Rename class"
          description="Students see this name on their dashboard."
          onClose={close}
          footer={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <Button onClick={close}>Save name</Button>
            </>
          }
        >
          <FormField label="Class name">
            {(control) => <Input {...control} defaultValue="Grade 7 A, Robotics" />}
          </FormField>
        </Modal>
        <ConfirmDialog
          open={open === 'confirm'}
          title="Release lesson 3 to Grade 7 A?"
          description="Students in this class will see “Sensors and motors” on their dashboard."
          confirmLabel="Release lesson"
          onConfirm={close}
          onCancel={close}
        />
        <ConfirmDialog
          open={open === 'danger'}
          tone="danger"
          title="Remove Aarav Sharma from Grade 7 A?"
          description="Aarav loses access to this class. Submitted work and grades are kept."
          confirmLabel="Remove student"
          pendingLabel="Removing…"
          pending={pending}
          onConfirm={() => {
            setPending(true);
          }}
          onCancel={close}
        />
      </Demo>

      <Demo title="Spinner">
        <StateGrid>
          <State label="Inline">
            <span className="inline-flex items-center gap-2 text-sm text-neutral-600">
              <Spinner /> Loading lessons…
            </span>
          </State>
          <State label="Primary">
            <Spinner className="size-6 text-primary" />
          </State>
        </StateGrid>
      </Demo>
    </GallerySection>
  );
}
