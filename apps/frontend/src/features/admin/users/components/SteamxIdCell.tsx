import { CopyButton } from '@/components/ui/copy-button';

export function SteamxIdCell({ steamxId }: { steamxId: string }) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1 align-middle">
      <span className="truncate font-mono text-xs">{steamxId}</span>
      <CopyButton value={steamxId} label="SteamX ID" />
    </span>
  );
}
