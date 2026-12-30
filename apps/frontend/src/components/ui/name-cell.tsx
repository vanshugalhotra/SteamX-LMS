import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { AvatarInitial } from './avatar-initial';

interface NameCellProps {
  /** Keeps the avatar colour the same on every page. */
  id: string;
  name: string;
  /** Replaces the first letter of the name, e.g. "8A" for a class. */
  initials?: string;
  /** Only when the table row itself is not a link. */
  link?: { to: string; state?: unknown };
  /** Under the name, e.g. the SteamX ID. */
  detail?: ReactNode;
  className?: string;
}

/** First column of a table of people or classes: the avatar, the name and an optional line. */
export function NameCell({ id, name, initials, link, detail, className }: NameCellProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      <AvatarInitial name={name} initials={initials} colorId={id} />
      <div className="min-w-0">
        {link ? (
          <Link
            to={link.to}
            state={link.state}
            className="block truncate text-sm font-semibold text-neutral-900 underline-offset-2 hover:underline"
          >
            {name}
          </Link>
        ) : (
          <p className="truncate text-sm font-semibold text-neutral-900">{name}</p>
        )}
        {detail && <div className="wrap-anywhere text-xs text-neutral-600">{detail}</div>}
      </div>
    </div>
  );
}
