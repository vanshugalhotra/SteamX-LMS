import { Menu } from '@base-ui/react/menu';
import { Ellipsis } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { PortalIcon, type IconName } from '@/components/PortalIcon';
import { cn } from '@/lib/utils';

export interface MenuAction {
  label: string;
  /** A name uses the sidebar's icon, for actions that open one of its pages. */
  icon: LucideIcon | IconName;
  disabled?: boolean;
  danger?: boolean;
  onSelect: () => void;
}

const TRIGGERS = {
  plain:
    'rounded-lg text-neutral-600 hover:bg-neutral-200/70 hover:text-neutral-900 data-popup-open:bg-primary-tint data-popup-open:text-primary-dark',
  // For a coloured card cover.
  floating:
    'rounded-full bg-white text-neutral-700 shadow-sm hover:bg-neutral-900 hover:text-white data-popup-open:bg-neutral-900 data-popup-open:text-white',
} as const;

export function ActionMenu({
  label,
  actions,
  group,
  trigger = 'plain',
}: {
  label: string;
  actions: MenuAction[];
  /** More actions under their own small title. */
  group?: { title: string; actions: MenuAction[] };
  trigger?: keyof typeof TRIGGERS;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        type="button"
        aria-label={label}
        className={cn(
          // The invisible edge keeps a 44px touch target.
          "relative grid size-9 shrink-0 place-items-center transition-colors after:absolute after:-inset-1 after:content-[''] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          TRIGGERS[trigger],
        )}
      >
        <Ellipsis className="size-5" strokeWidth={2} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Menu.Popup className="max-h-(--available-height) max-w-72 min-w-56 overflow-y-auto origin-(--transform-origin) rounded-lg border border-border bg-white p-1.5 text-neutral-800 shadow-overlay outline-none transition-[opacity,scale] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none">
            <MenuItems actions={actions} />
            {group && (
              <>
                {actions.length > 0 && <MenuDivider />}
                <Menu.Group>
                  <Menu.GroupLabel className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-neutral-500">
                    {group.title}
                  </Menu.GroupLabel>
                  <MenuItems actions={group.actions} />
                </Menu.Group>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function MenuItems({ actions }: { actions: MenuAction[] }) {
  const firstDanger = actions.findIndex((action) => action.danger);

  return actions.map(({ label, icon, disabled, danger, onSelect }, index) => (
    <div key={label} role="presentation">
      {/* Keeps delete and similar actions away from the everyday ones. */}
      {index > 0 && index === firstDanger && <MenuDivider />}
      <Menu.Item
        disabled={disabled}
        onClick={onSelect}
        className={cn(
          'group flex min-h-10 cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium outline-none data-disabled:cursor-default data-disabled:opacity-50 pointer-coarse:min-h-11',
          danger
            ? 'text-danger-ink data-highlighted:bg-danger-tint'
            : 'text-neutral-800 data-highlighted:bg-primary-tint data-highlighted:text-primary-dark',
        )}
      >
        <MenuIcon icon={icon} danger={danger} />
        {label}
      </Menu.Item>
    </div>
  ));
}

function MenuIcon({ icon: Icon, danger }: Pick<MenuAction, 'icon' | 'danger'>) {
  if (typeof Icon === 'string') return <PortalIcon name={Icon} className="size-6" />;
  return (
    <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center">
      <Icon
        className={cn(
          'size-4',
          !danger && 'text-neutral-500 group-data-highlighted:text-primary-dark',
        )}
        strokeWidth={1.75}
      />
    </span>
  );
}

function MenuDivider() {
  return <Menu.Separator className="-mx-1.5 my-1.5 h-px bg-border" />;
}
