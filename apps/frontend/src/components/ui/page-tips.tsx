import { Popover } from '@base-ui/react/popover';
import { Info, Lightbulb, X } from 'lucide-react';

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
          sideOffset={8}
          collisionPadding={16}
          className="z-50"
        >
          <Popover.Popup className="flex max-h-(--available-height) w-80 max-w-[calc(100vw-2rem)] origin-(--transform-origin) flex-col overflow-hidden rounded-lg border border-border bg-white text-sm text-neutral-800 shadow-overlay outline-none transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none">
            <div className="flex shrink-0 items-center gap-2 border-b border-yellow-200 bg-yellow-100 py-1 pr-1 pl-3">
              <Lightbulb
                className="size-4 shrink-0 text-neutral-900"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Popover.Title className="flex-1 text-sm font-semibold text-neutral-900">
                Good to know
              </Popover.Title>
              <Popover.Close
                aria-label="Close"
                className="grid size-8 shrink-0 place-items-center rounded-lg text-neutral-700 transition-colors hover:bg-neutral-900/10 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-ring motion-reduce:transition-none pointer-coarse:size-11"
              >
                <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </Popover.Close>
            </div>
            <ul className="scrollbar-subtle divide-y divide-neutral-200 overflow-y-auto px-3 py-0.5">
              {tips.map((tip) => (
                <li key={tip} className="group/tip flex gap-2 py-2">
                  <span
                    aria-hidden="true"
                    className="mt-2 size-1.5 shrink-0 rounded-full bg-yellow-500 group-only/tip:hidden"
                  />
                  {tip}
                </li>
              ))}
            </ul>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
