import { Archive, KeyRound, Pencil, Plus, Trash2, UserMinus } from 'lucide-react';
import { ActionMenu } from '@/components/ui/action-menu';
import { Button } from '@/components/ui/button';
import { CopyButton } from '@/components/ui/copy-button';
import { Tooltip } from '@/components/ui/tooltip';
import { Demo, GallerySection, State, StateGrid } from './gallery-layout';

const VARIANTS = [
  { variant: 'default', name: 'Primary', label: 'Add student' },
  { variant: 'secondary', name: 'Secondary', label: 'Cancel' },
  { variant: 'ghost', name: 'Ghost', label: 'Clear filters' },
  { variant: 'danger', name: 'Danger', label: 'Remove student' },
] as const;

const ROW_ACTIONS = [
  { label: 'Edit details', icon: Pencil, onSelect: () => undefined },
  { label: 'Reset password', icon: KeyRound, onSelect: () => undefined },
  { label: 'Archive', icon: Archive, disabled: true, onSelect: () => undefined },
  { label: 'Remove from class', icon: UserMinus, danger: true, onSelect: () => undefined },
];

export function ActionsSection() {
  return (
    <GallerySection
      id="actions"
      title="Buttons and actions"
      description="One primary button per screen. Hover and Focus columns are pinned with data-preview; press Tab anywhere on the page to see the real focus ring."
    >
      <Demo title="Button: variant × state" className="space-y-8">
        {VARIANTS.map(({ variant, name, label }) => (
          <div key={variant}>
            <p className="mb-3 text-sm font-medium">{name}</p>
            <StateGrid>
              <State label="Default">
                <Button variant={variant}>{label}</Button>
              </State>
              <State label="Hover">
                <Button variant={variant} data-preview="hover">
                  {label}
                </Button>
              </State>
              <State label="Focus">
                <Button variant={variant} data-preview="focus">
                  {label}
                </Button>
              </State>
              <State label="Disabled">
                <Button variant={variant} disabled>
                  {label}
                </Button>
              </State>
              <State label="Loading">
                <Button variant={variant} loading>
                  Saving…
                </Button>
              </State>
            </StateGrid>
          </div>
        ))}
      </Demo>

      <Demo title="Button: sizes and icons">
        <div className="flex flex-wrap items-center gap-4">
          <Button size="sm">Small</Button>
          <Button>Default (44px, touch-safe)</Button>
          <Button size="lg">Large</Button>
          <Button>
            <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Add student
          </Button>
          <Button variant="dangerOutline">
            <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
            Delete course
          </Button>
        </div>
        <p className="mt-4 text-xs text-neutral-500">
          Legacy variant names (brand, outline, dark, coralOutline, neo) still work and map onto
          primary or secondary until pages are migrated.
        </p>
      </Demo>

      <Demo title="Copy button">
        <StateGrid>
          <State label="Icon only">
            <span className="inline-flex items-center gap-1 font-mono text-sm">
              STX-7A-0142
              <CopyButton value="STX-7A-0142" label="SteamX ID" />
            </span>
          </State>
          <State label="With text">
            <CopyButton value="STX-7A-0142" label="SteamX ID" showText />
          </State>
          <State label="Click to see Copied">
            <CopyButton value="Mango-River-42" label="temporary password" showText />
          </State>
        </StateGrid>
      </Demo>

      <Demo title="Dropdown menu and tooltip">
        <StateGrid>
          <State label="Row actions (open it)">
            <ActionMenu label="Actions for Aarav Sharma" actions={ROW_ACTIONS} />
          </State>
          <State label="Tooltip on hover or focus">
            <Tooltip content="Thursday, 12 March 2026, 10:30 am">
              <button
                type="button"
                className="rounded-sm text-sm text-neutral-800 underline decoration-dotted underline-offset-4 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                12 Mar
              </button>
            </Tooltip>
          </State>
        </StateGrid>
      </Demo>
    </GallerySection>
  );
}
