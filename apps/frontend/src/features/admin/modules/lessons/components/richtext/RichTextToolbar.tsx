import { Popover } from '@base-ui/react/popover';
import { useRef, useState, type KeyboardEvent } from 'react';
import { useEditorState, type ChainedCommands, type Editor } from '@tiptap/react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ALargeSmall,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  ChevronDown,
  Ellipsis,
  Highlighter,
  Heading1,
  Heading2,
  Heading3,
  Info,
  Lightbulb,
  MessageSquareText,
  Pilcrow,
  RemoveFormatting,
  Rows3,
  Table2,
  TriangleAlert,
  Trash2,
  Target,
  type LucideIcon,
} from 'lucide-react';
import { LinkForm } from './LinkForm';
import { TOOLBAR_ITEMS } from './toolbar-config';
import {
  CALLOUT_VARIANTS,
  HIGHLIGHT_COLORS,
  TEXT_COLORS,
} from '@/components/lesson-content/content-options';

const TEXT_SWATCHES: Record<(typeof TEXT_COLORS)[number], string> = {
  gray: 'bg-rt-gray',
  red: 'bg-rt-red',
  orange: 'bg-rt-orange',
  green: 'bg-rt-green',
  blue: 'bg-rt-blue',
};

const HIGHLIGHT_SWATCHES: Record<(typeof HIGHLIGHT_COLORS)[number], string> = {
  yellow: 'bg-rt-mark-yellow',
  green: 'bg-rt-mark-green',
  pink: 'bg-rt-mark-pink',
};

const CALLOUT_ICONS: Record<(typeof CALLOUT_VARIANTS)[number], LucideIcon> = {
  note: Info,
  tip: Lightbulb,
  warning: TriangleAlert,
  objective: Target,
};

const BLOCK_STYLES = [
  { label: 'Paragraph', icon: Pilcrow },
  { label: 'Heading 1', icon: Heading1 },
  { label: 'Heading 2', icon: Heading2 },
  { label: 'Heading 3', icon: Heading3 },
] as const;

const ALIGNMENTS = [
  { label: 'Align left', value: 'left', icon: AlignLeft },
  { label: 'Align center', value: 'center', icon: AlignCenter },
  { label: 'Align right', value: 'right', icon: AlignRight },
  { label: 'Justify', value: 'justify', icon: AlignJustify },
] as const;

const TABLE_CONTROLS: {
  label: string;
  icon: LucideIcon;
  run: (chain: ChainedCommands) => ChainedCommands;
  needs?: 'canDeleteRow' | 'canDeleteColumn';
  danger?: boolean;
}[] = [
  { label: 'Toggle table header row', icon: Rows3, run: (c) => c.toggleHeaderRow() },
  { label: 'Add table row', icon: BetweenHorizontalStart, run: (c) => c.addRowAfter() },
  { label: 'Add table column', icon: BetweenVerticalStart, run: (c) => c.addColumnAfter() },
  {
    label: 'Remove table row',
    icon: Rows3,
    run: (c) => c.deleteRow(),
    needs: 'canDeleteRow',
    danger: true,
  },
  {
    label: 'Remove table column',
    icon: BetweenVerticalStart,
    run: (c) => c.deleteColumn(),
    needs: 'canDeleteColumn',
    danger: true,
  },
  { label: 'Delete table', icon: Trash2, run: (c) => c.deleteTable(), danger: true },
];

interface PaletteOption {
  label: string;
  value: string;
  swatchClass: string;
}

function getStringAttribute(editor: Editor, name: string, attribute: string): string | undefined {
  const attributes: unknown = editor.getAttributes(name);
  if (typeof attributes !== 'object' || attributes === null || !(attribute in attributes)) {
    return undefined;
  }
  const value: unknown = Reflect.get(attributes, attribute);
  return typeof value === 'string' ? value : undefined;
}

function ToolbarButton({
  label,
  icon: Icon,
  active = false,
  disabled = false,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={active}
      data-toolbar-item
      disabled={disabled}
      className="grid size-9 shrink-0 place-items-center rounded-lg text-brand-navy outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40 aria-pressed:bg-white aria-pressed:shadow-sm"
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onClick}
    >
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}

function PalettePopover({
  label,
  icon: Icon,
  value,
  options,
  onSelect,
  markerClass,
  disabled,
}: {
  label: string;
  icon: LucideIcon;
  value: string;
  options: PaletteOption[];
  onSelect: (value: string) => void;
  markerClass?: string;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        type="button"
        aria-label={label}
        title={label}
        data-toolbar-item
        disabled={disabled}
        className="relative grid size-9 shrink-0 place-items-center rounded-lg text-brand-navy outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
        onMouseDown={(event) => {
          event.preventDefault();
        }}
      >
        <Icon className="size-4" aria-hidden="true" />
        <span
          aria-hidden="true"
          className={`absolute bottom-1.5 left-2 right-2 h-0.5 rounded-full ${
            value ? (markerClass ?? 'bg-brand-primary') : 'bg-transparent'
          }`}
        />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup className="min-w-60 rounded-2xl border border-brand-line bg-white p-4 shadow-xl outline-none">
            <Popover.Title className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-gray-600">
              {label}
            </Popover.Title>
            <div role="group" aria-label={`${label} options`} className="flex flex-wrap gap-2">
              {options.map((option) => (
                <button
                  key={option.value || 'none'}
                  type="button"
                  aria-label={option.label}
                  aria-pressed={value === option.value}
                  className="flex min-w-12 flex-col items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-brand-navy outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring"
                  onMouseDown={(event) => {
                    event.preventDefault();
                  }}
                  onClick={() => {
                    onSelect(option.value);
                    setOpen(false);
                  }}
                >
                  <span
                    aria-hidden="true"
                    className={`relative size-8 rounded-full border border-brand-line ${
                      option.swatchClass || 'bg-white'
                    } ${
                      option.value === ''
                        ? 'after:absolute after:inset-0 after:bg-[linear-gradient(135deg,transparent_47%,#d64550_48%,#d64550_52%,transparent_53%)]'
                        : ''
                    } ${value === option.value ? 'ring-2 ring-brand-navy ring-offset-2' : ''}`}
                  />
                  {option.label}
                </button>
              ))}
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function RichTextToolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [linkOpen, setLinkOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [styleOpen, setStyleOpen] = useState(false);
  const [calloutOpen, setCalloutOpen] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      items: TOOLBAR_ITEMS.map((item) => ({
        active: item.active ? e.isActive(...item.active) : false,
        enabled: item.can?.(e) ?? true,
      })),
      color: getStringAttribute(e, 'textStyle', 'color') ?? '',
      highlight: getStringAttribute(e, 'highlight', 'color') ?? '',
      alignment:
        getStringAttribute(e, 'paragraph', 'textAlign') ??
        getStringAttribute(e, 'heading', 'textAlign') ??
        'left',
      codeLanguage: getStringAttribute(e, 'codeBlock', 'language') ?? '',
      code: e.isActive('codeBlock'),
      calloutVariant: getStringAttribute(e, 'callout', 'variant') ?? '',
      table: e.isActive('table'),
      canDeleteRow: e.can().deleteRow(),
      canDeleteColumn: e.can().deleteColumn(),
      blockStyle: e.isActive('heading', { level: 1 })
        ? 'Heading 1'
        : e.isActive('heading', { level: 2 })
          ? 'Heading 2'
          : e.isActive('heading', { level: 3 })
            ? 'Heading 3'
            : 'Paragraph',
    }),
  });

  const itemIndex = (label: string) => TOOLBAR_ITEMS.findIndex((item) => item.label === label);
  const itemState = (label: string) => state.items[itemIndex(label)];
  const runItem = (label: string) => {
    const item = TOOLBAR_ITEMS.find((candidate) => candidate.label === label);
    if (!item || disabled || !(item.can?.(editor) ?? true)) return;
    if (item.run === 'link') {
      setLinkOpen(true);
      return;
    }
    item.run(editor.chain().focus()).run();
  };
  const renderAction = (label: string) => {
    const item = TOOLBAR_ITEMS.find((candidate) => candidate.label === label);
    const itemStatus = itemState(label);
    if (!item) return null;
    return (
      <ToolbarButton
        key={label}
        label={label}
        icon={item.icon}
        active={itemStatus.active}
        disabled={disabled || !itemStatus.enabled}
        onClick={() => {
          runItem(label);
          setMoreOpen(false);
        }}
      />
    );
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      setStyleOpen(false);
      setCalloutOpen(false);
      setMoreOpen(false);
      return;
    }
    if (
      !(event.target instanceof HTMLButtonElement) ||
      !event.target.hasAttribute('data-toolbar-item')
    ) {
      return;
    }
    const actions = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLButtonElement>(
        '[data-toolbar-item]:not(:disabled)',
      ) ?? [],
    );
    const current = actions.indexOf(event.target);
    if (current < 0) return;
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % actions.length
        : event.key === 'ArrowLeft'
          ? (current - 1 + actions.length) % actions.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? actions.length - 1
              : -1;
    if (next < 0) return;
    event.preventDefault();
    actions[next]?.focus();
  };
  const colorOptions: PaletteOption[] = [
    { label: 'None', value: '', swatchClass: '' },
    ...TEXT_COLORS.map((value) => ({
      label: value[0].toUpperCase() + value.slice(1),
      value,
      swatchClass: TEXT_SWATCHES[value],
    })),
  ];
  const highlightOptions: PaletteOption[] = [
    ...HIGHLIGHT_COLORS.map((value) => ({
      label: value[0].toUpperCase() + value.slice(1),
      value,
      swatchClass: HIGHLIGHT_SWATCHES[value],
    })),
    { label: 'None', value: '', swatchClass: '' },
  ];

  return (
    <>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Text formatting"
        className="flex flex-wrap items-center gap-1 border-b border-brand-line bg-brand-side/50 p-2"
        onKeyDown={onKeyDown}
      >
        <Popover.Root open={styleOpen} onOpenChange={setStyleOpen}>
          <Popover.Trigger
            type="button"
            aria-label="Paragraph style"
            data-toolbar-item
            disabled={disabled}
            className="flex h-9 min-w-32 items-center justify-between gap-2 rounded-lg bg-brand-chip px-3 text-xs font-medium text-brand-navy outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            {state.blockStyle}
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
              <Popover.Popup className="min-w-44 rounded-xl border border-brand-line bg-white p-1.5 shadow-xl outline-none">
                <div role="group" aria-label="Paragraph style options">
                  {BLOCK_STYLES.map(({ label, icon: Icon }) => (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={state.blockStyle === label}
                      className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-left text-xs text-brand-navy outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-brand-side aria-pressed:font-semibold"
                      onMouseDown={(event) => {
                        event.preventDefault();
                      }}
                      onClick={() => {
                        runItem(label);
                        setStyleOpen(false);
                      }}
                    >
                      <Icon className="size-3.5" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>

        <span
          role="separator"
          aria-orientation="vertical"
          className="mx-1 h-5 w-px bg-brand-line"
        />
        {(['Bold', 'Italic', 'Underline'] as const).map(renderAction)}
        <PalettePopover
          label="Text color"
          icon={ALargeSmall}
          value={state.color}
          options={colorOptions}
          disabled={disabled}
          markerClass={
            state.color ? TEXT_SWATCHES[state.color as (typeof TEXT_COLORS)[number]] : ''
          }
          onSelect={(value) => {
            const chain = editor.chain().focus();
            if (value) chain.setColor(value).run();
            else chain.unsetColor().run();
          }}
        />
        <PalettePopover
          label="Highlight"
          icon={Highlighter}
          value={state.highlight}
          options={highlightOptions}
          disabled={disabled}
          markerClass={
            state.highlight
              ? HIGHLIGHT_SWATCHES[state.highlight as (typeof HIGHLIGHT_COLORS)[number]]
              : ''
          }
          onSelect={(value) => {
            const chain = editor.chain().focus();
            if (value) chain.setHighlight({ color: value }).run();
            else chain.unsetHighlight().run();
          }}
        />
        <span
          role="separator"
          aria-orientation="vertical"
          className="mx-1 h-5 w-px bg-brand-line"
        />
        {(['Bullet list', 'Checklist', 'Link'] as const).map(renderAction)}

        <Popover.Root open={calloutOpen} onOpenChange={setCalloutOpen}>
          <Popover.Trigger
            type="button"
            aria-label="Callout"
            aria-pressed={Boolean(state.calloutVariant)}
            data-toolbar-item
            disabled={disabled}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-brand-navy outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 aria-pressed:bg-white aria-pressed:shadow-sm"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            <MessageSquareText className="size-4" aria-hidden="true" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
              <Popover.Popup className="min-w-48 rounded-xl border border-brand-line bg-white p-1.5 shadow-xl outline-none">
                <div role="group" aria-label="Callout styles">
                  {CALLOUT_VARIANTS.map((variant) => {
                    const Icon = CALLOUT_ICONS[variant];
                    return (
                      <button
                        key={variant}
                        type="button"
                        aria-pressed={state.calloutVariant === variant}
                        className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-xs text-brand-navy outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-brand-side aria-pressed:font-semibold"
                        onMouseDown={(event) => {
                          event.preventDefault();
                        }}
                        onClick={() => {
                          const chain = editor.chain().focus();
                          if (editor.isActive('callout')) {
                            chain.updateAttributes('callout', { variant }).run();
                          } else {
                            chain.wrapIn('callout', { variant }).run();
                          }
                          setCalloutOpen(false);
                        }}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        {variant[0].toUpperCase() + variant.slice(1)}
                      </button>
                    );
                  })}
                  {state.calloutVariant && (
                    <button
                      type="button"
                      className="mt-1 flex h-9 w-full items-center gap-2 rounded-lg border-t border-brand-line px-3 text-xs text-danger outline-none hover:bg-danger-soft focus-visible:ring-2 focus-visible:ring-ring"
                      onMouseDown={(event) => {
                        event.preventDefault();
                      }}
                      onClick={() => {
                        editor.chain().focus().lift('callout').run();
                        setCalloutOpen(false);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      Remove callout
                    </button>
                  )}
                </div>
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <ToolbarButton
          label="Insert table"
          icon={Table2}
          disabled={disabled}
          onClick={() => {
            editor.chain().focus().insertTable({ rows: 2, cols: 3, withHeaderRow: true }).run();
          }}
        />
        {renderAction('Code block')}

        <Popover.Root open={moreOpen} onOpenChange={setMoreOpen}>
          <Popover.Trigger
            type="button"
            aria-label="More options"
            title="More options"
            data-toolbar-item
            disabled={disabled}
            className="grid size-9 shrink-0 place-items-center rounded-lg text-brand-navy outline-none hover:bg-white focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 aria-expanded:bg-white"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            <Ellipsis className="size-4" aria-hidden="true" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
              <Popover.Popup className="w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-brand-line bg-white p-3 shadow-xl outline-none">
                <section aria-label="More text options">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-600">
                    Text
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    {(['Strikethrough', 'Superscript', 'Subscript', 'Inline code'] as const).map(
                      renderAction,
                    )}
                    <ToolbarButton
                      label="Clear formatting"
                      icon={RemoveFormatting}
                      disabled={disabled}
                      onClick={() => {
                        editor.chain().focus().unsetAllMarks().clearNodes().run();
                        setMoreOpen(false);
                      }}
                    />
                  </div>
                </section>
                <section className="mt-3 border-t border-brand-line pt-3" aria-label="Alignment">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-600">
                    Align
                  </p>
                  <div className="flex items-center gap-1" role="group" aria-label="Text alignment">
                    {ALIGNMENTS.map(({ label, value, icon: Icon }) => (
                      <ToolbarButton
                        key={value}
                        label={label}
                        icon={Icon}
                        active={state.alignment === value}
                        disabled={disabled}
                        onClick={() => {
                          editor.chain().focus().setTextAlign(value).run();
                          setMoreOpen(false);
                        }}
                      />
                    ))}
                  </div>
                </section>
                <section
                  className="mt-3 border-t border-brand-line pt-3"
                  aria-label="Insert options"
                >
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-600">
                    Insert
                  </p>
                  <div className="flex flex-wrap items-center gap-1">
                    {(['Numbered list', 'Blockquote', 'Divider'] as const).map(renderAction)}
                  </div>
                </section>
                {state.code && (
                  <section
                    className="mt-3 border-t border-brand-line pt-3"
                    aria-label="Code language"
                  >
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-gray-600">
                      Code language
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { label: 'Plain text', value: '' },
                        { label: 'Python', value: 'python' },
                        { label: 'C++', value: 'cpp' },
                        { label: 'JavaScript', value: 'javascript' },
                        { label: 'HTML', value: 'html' },
                        { label: 'Java', value: 'java' },
                      ].map(({ label, value }) => (
                        <button
                          key={value || 'plain'}
                          type="button"
                          aria-pressed={state.codeLanguage === value}
                          className="rounded-lg px-2 py-1.5 text-xs text-brand-navy outline-none hover:bg-brand-side focus-visible:ring-2 focus-visible:ring-ring aria-pressed:bg-brand-side aria-pressed:font-semibold"
                          onMouseDown={(event) => {
                            event.preventDefault();
                          }}
                          onClick={() => {
                            editor
                              .chain()
                              .focus()
                              .updateAttributes('codeBlock', { language: value || null })
                              .run();
                            setMoreOpen(false);
                          }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>

        {state.table && (
          <div
            className="flex items-center gap-1 border-l border-brand-line pl-1"
            role="group"
            aria-label="Table controls"
          >
            {TABLE_CONTROLS.map((control) => {
              const Icon = control.icon;
              return (
                <ToolbarButton
                  key={control.label}
                  label={control.label}
                  icon={Icon}
                  disabled={disabled || (control.needs !== undefined && !state[control.needs])}
                  onClick={() => {
                    control.run(editor.chain().focus()).run();
                  }}
                />
              );
            })}
          </div>
        )}
        <span className="ml-auto" aria-hidden="true" />
        {renderAction('Undo')}
        {renderAction('Redo')}
      </div>
      {linkOpen && (
        <LinkForm
          editor={editor}
          onClose={() => {
            setLinkOpen(false);
          }}
        />
      )}
    </>
  );
}
