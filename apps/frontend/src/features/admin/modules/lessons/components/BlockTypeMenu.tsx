// Block pickers: the floating menu (insert divider, column slot) and the inline tile grid.
import { useState, type ReactNode } from 'react';
import { Menu } from '@base-ui/react/menu';
import { LessonIcon } from '@/components/lesson-content/lesson-icons';
import type { AddableBlock } from '../model/blocks';

export function BlockTile({ type, label, icon }: Pick<AddableBlock, 'type' | 'label' | 'icon'>) {
  return (
    <>
      <span className="le-tp" data-tone={type}>
        <LessonIcon name={icon} />
      </span>
      {label}
    </>
  );
}

export function BlockTypeMenu({
  items,
  disabledItems = {},
  title,
  note,
  variant = 'row',
  disabled,
  label,
  className,
  onOpenChange,
  onSelect,
  children,
}: {
  items: readonly AddableBlock[];
  /** Items shown but not selectable, with the reason shown under the label. */
  disabledItems?: Partial<Record<AddableBlock['type'], string>>;
  title?: string;
  note?: string;
  /** 'row' is the insert-divider strip; 'grid' is the three-column column picker. */
  variant?: 'row' | 'grid';
  disabled: boolean;
  label: string;
  className: string;
  onOpenChange?: (open: boolean) => void;
  onSelect: (create: AddableBlock['create']) => void;
  children: ReactNode;
}) {
  return (
    <Menu.Root onOpenChange={onOpenChange}>
      <Menu.Trigger type="button" disabled={disabled} aria-label={label} className={className}>
        {children}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          side="bottom"
          align="center"
          sideOffset={8}
          className="z-50 max-w-[calc(100vw-1.5rem)]"
        >
          <Menu.Popup className={variant === 'row' ? 'lesson-ui le-pop' : 'lesson-ui le-fp'}>
            {title && <p className="le-h5">{title}</p>}
            <div className={variant === 'grid' ? 'le-add-col' : 'contents'}>
              {items.map(({ type, label: itemLabel, icon, create }) => {
                const reason = disabledItems[type];
                return (
                  <Menu.Item
                    key={type}
                    disabled={Boolean(reason)}
                    title={reason}
                    onClick={() => {
                      onSelect(create);
                    }}
                    className="le-tl"
                  >
                    <BlockTile type={type} label={itemLabel} icon={icon} />
                    {reason && <small>{reason}</small>}
                  </Menu.Item>
                );
              })}
            </div>
            {note && <p className="le-mt mx-0.5 mt-2 max-w-66">{note}</p>}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

/** The "+" between two blocks; the dashed guide stays visible while its menu is open. */
export function BlockInsertDivider({
  items,
  disabled,
  position,
  onInsert,
}: {
  items: readonly AddableBlock[];
  disabled: boolean;
  position: number;
  onInsert: (create: AddableBlock['create']) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={open ? 'le-ins is-open' : 'le-ins'}>
      <BlockTypeMenu
        items={items}
        disabled={disabled}
        label={`Insert block before block ${String(position)}`}
        className=""
        onOpenChange={setOpen}
        onSelect={onInsert}
      >
        <LessonIcon name="plus" />
      </BlockTypeMenu>
    </div>
  );
}
