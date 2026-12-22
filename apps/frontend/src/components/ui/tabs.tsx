import { Tabs as TabsPrimitive } from '@base-ui/react/tabs';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TabItem {
  value: string;
  label: string;
  content: ReactNode;
  disabled?: boolean;
}

interface TabsProps {
  /** Accessible name for the tab list. */
  label: string;
  items: TabItem[];
  /** Controlled mode; leave out to let the component remember the selection. */
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

export function Tabs({ label, items, value, onValueChange, className }: TabsProps) {
  return (
    <TabsPrimitive.Root
      className={className}
      {...(value === undefined ? { defaultValue: items[0]?.value } : { value })}
      onValueChange={(next: string) => {
        onValueChange?.(next);
      }}
    >
      <TabsPrimitive.List
        aria-label={label}
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {items.map((item) => (
          <TabsPrimitive.Tab
            key={item.value}
            value={item.value}
            disabled={item.disabled}
            className={cn(
              '-mb-px h-11 shrink-0 border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap text-neutral-600 outline-none',
              'hover:text-neutral-900 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
              'data-active:border-primary data-active:text-primary-dark data-disabled:cursor-not-allowed data-disabled:opacity-50',
            )}
          >
            {item.label}
          </TabsPrimitive.Tab>
        ))}
      </TabsPrimitive.List>
      {items.map((item) => (
        <TabsPrimitive.Panel
          key={item.value}
          value={item.value}
          className="pt-4 outline-none focus-visible:outline-2 focus-visible:outline-ring"
        >
          {item.content}
        </TabsPrimitive.Panel>
      ))}
    </TabsPrimitive.Root>
  );
}
