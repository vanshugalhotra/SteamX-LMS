import { Popover } from '@base-ui/react/popover';
import { Info } from 'lucide-react';

/**
 * The "i" button beside a page title. Opens a few short things to know about the page.
 * Not for anything that can lose work: use an Alert or a ConfirmDialog for that.
 */
export function PageTips({ tips }: { tips: string[] }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        aria-label="Good to know"
        // The negative margin keeps a 44px touch target without making the title row taller.
        className="-my-2 grid size-11 shrink-0 place-items-center rounded-full text-current hover:bg-neutral-900/10 focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-neutral-900/10"
      >
        <Info className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={16}
          className="z-50"
        >
          <Popover.Popup className="max-h-(--available-height) w-96 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-lg border border-border bg-white p-4 text-sm text-neutral-800 shadow-overlay outline-none">
            <Popover.Title className="text-base font-semibold text-neutral-900">
              Good to know
            </Popover.Title>
            <ul className="mt-2 list-disc space-y-2 pl-5">
              {tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
