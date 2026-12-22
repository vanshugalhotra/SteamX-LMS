import { Menu } from '@base-ui/react/menu';
import { Ellipsis } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface MenuAction {
  label: string;
  icon: LucideIcon;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

export function ActionMenu({ label, actions }: { label: string; actions: MenuAction[] }) {
  return (
    <Menu.Root>
      <Menu.Trigger
        type="button"
        aria-label={label}
        className="grid size-11 shrink-0 place-items-center rounded-lg text-neutral-600 outline-none hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-popup-open:bg-neutral-100"
      >
        <Ellipsis className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={4} className="z-50">
          <Menu.Popup className="min-w-48 rounded-lg border border-border bg-white p-1 text-neutral-800 shadow-overlay outline-none">
            {actions.map(({ label: actionLabel, icon: Icon, disabled, danger, onSelect }) => (
              <Menu.Item
                key={actionLabel}
                disabled={disabled}
                onClick={onSelect}
                className={`flex h-10 cursor-default items-center gap-2 rounded-md px-3 text-sm outline-none data-disabled:opacity-50 ${
                  danger
                    ? 'text-danger-ink data-highlighted:bg-danger-tint'
                    : 'text-neutral-800 data-highlighted:bg-neutral-100'
                }`}
              >
                <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />
                {actionLabel}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
