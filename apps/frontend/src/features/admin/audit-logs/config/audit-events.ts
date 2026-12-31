import { Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import type { AuditEvent } from '../model/types';

/** The name, icon and colours of each event, for its badge, the history and the dialog. */
export const EVENTS: Record<
  AuditEvent,
  {
    label: string;
    icon: LucideIcon;
    variant: 'success' | 'info' | 'danger';
    /** Small icon circle in the history. */
    tint: string;
    /** Strong icon tile and the band behind it, at the top of the dialog. */
    solid: string;
    band: string;
  }
> = {
  added: {
    label: 'Added',
    icon: Plus,
    variant: 'success',
    tint: 'bg-success-tint text-success-ink ring-success/25',
    solid: 'bg-success text-white',
    band: 'border-success/25 bg-success-tint',
  },
  modified: {
    label: 'Modified',
    icon: Pencil,
    variant: 'info',
    tint: 'bg-info-tint text-info-ink ring-info/25',
    solid: 'bg-info text-white',
    band: 'border-info/25 bg-info-tint',
  },
  deleted: {
    label: 'Deleted',
    icon: Trash2,
    variant: 'danger',
    tint: 'bg-danger-tint text-danger-ink ring-danger/25',
    solid: 'bg-danger text-white',
    band: 'border-danger/25 bg-danger-tint',
  },
};
