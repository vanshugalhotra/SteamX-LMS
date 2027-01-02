import { useEffect, useRef, useState } from 'react';
import { Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { checkMaintenance, useMaintenanceNotice, type MaintenanceNotice } from './maintenance';

const CHECK_INTERVAL_MS = 60_000;

/** Covers the page during maintenance and closes by itself once the API answers again. */
export function MaintenanceDialog() {
  const notice = useMaintenanceNotice();
  return notice && <OpenDialog notice={notice} />;
}

function OpenDialog({ notice }: { notice: MaintenanceNotice }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [checking, setChecking] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    const check = setInterval(() => void checkMaintenance(), CHECK_INTERVAL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(check);
    };
  }, []);

  const { timer } = notice;
  const secondsLeft = timer && Math.ceil((timer.localEnd - now) / 1000);
  const overdue = secondsLeft !== null && secondsLeft <= 0;

  return (
    <Modal
      open
      locked
      dialogRef={dialogRef}
      icon={Wrench}
      title="We'll be back soon"
      description={
        overdue
          ? "This is taking a little longer than expected. We'll be back soon."
          : "We're doing some maintenance. Keep this page open so you don't lose unsaved work."
      }
      // Browsers let a second Escape close even a locked dialog.
      onClose={() => dialogRef.current?.showModal()}
      footer={
        <Button
          loading={checking}
          onClick={() => {
            setChecking(true);
            void checkMaintenance().finally(() => {
              setChecking(false);
            });
          }}
        >
          {checking ? 'Checking…' : 'Try again'}
        </Button>
      }
    >
      {timer && secondsLeft !== null && !overdue && (
        <p className="text-sm text-neutral-600">
          Back in about{' '}
          <span role="timer" className="block text-3xl font-semibold text-neutral-900 tabular-nums">
            {formatCountdown(secondsLeft)}
          </span>
          Expected by {formatIndiaTime(timer.endsAt)} IST
        </p>
      )}
    </Modal>
  );
}

function formatCountdown(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${String(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
}

function formatIndiaTime(time: number) {
  return new Date(time).toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: 'numeric',
    minute: '2-digit',
  });
}
