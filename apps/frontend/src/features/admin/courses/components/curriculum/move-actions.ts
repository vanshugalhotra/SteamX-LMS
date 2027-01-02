import { ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine } from 'lucide-react';
import type { MenuAction } from '@/components/ui/action-menu';

/** Menu actions that reorder a list, for keyboard and touch users who can't drag. */
export function getMoveActions(
  index: number,
  count: number,
  busy: boolean,
  onMoveTo: (toIndex: number) => void,
): MenuAction[] {
  const last = count - 1;
  const move = (label: string, icon: MenuAction['icon'], toIndex: number, disabled: boolean) => ({
    label,
    icon,
    disabled: busy || disabled,
    onSelect: () => {
      onMoveTo(toIndex);
    },
  });
  return [
    move('Move up', ArrowUp, index - 1, index === 0),
    move('Move down', ArrowDown, index + 1, index === last),
    move('Move to top', ArrowUpToLine, 0, index === 0),
    move('Move to bottom', ArrowDownToLine, last, index === last),
  ];
}
