// Formatting toolbar shown above every lesson text editor (text blocks, columns, accordions).
import { Popover } from '@base-ui/react/popover';
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { useEditorState, type Editor } from '@tiptap/react';
import { LessonIcon, type LessonIconName } from '@/components/lesson-content/lesson-icons';
import { CALLOUT_VARIANTS } from '@/components/lesson-content/content-options';
import { LinkForm } from './LinkForm';
import {
  ALIGNMENTS,
  CALLOUT_ICONS,
  CALLOUT_LABELS,
  HIGHLIGHT_SWATCHES,
  TEXT_COLOR_SWATCHES,
  TEXT_STYLES,
  TOOLBAR_ITEMS,
  type ToolbarItem,
} from './toolbar-config';

type PopoverKind = 'color' | 'highlight' | 'callout' | 'calloutMore' | 'link';
type CalloutVariant = (typeof CALLOUT_VARIANTS)[number];

function getStringAttribute(editor: Editor, name: string, attribute: string): string | undefined {
  const value: unknown = (editor.getAttributes(name) as Record<string, unknown>)[attribute];
  return typeof value === 'string' ? value : undefined;
}

const keepSelection = (event: { preventDefault: () => void }) => {
  event.preventDefault();
};

function ToolButton({
  label,
  icon,
  pressed,
  disabled,
  onClick,
}: {
  label: string;
  icon: LessonIconName;
  pressed?: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      aria-pressed={pressed}
      data-toolbar-item
      disabled={disabled}
      onMouseDown={keepSelection}
      onClick={onClick}
    >
      <LessonIcon name={icon} />
    </button>
  );
}

/** A toolbar button that opens a small floating panel. */
function ToolPopover({
  open,
  onOpenChange,
  label,
  disabled,
  pressed,
  trigger,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  label: string;
  disabled: boolean;
  /** The caret is in text that already has this format. */
  pressed?: boolean;
  trigger: ReactNode;
  children: ReactNode;
}) {
  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Trigger
        type="button"
        aria-label={label}
        data-tip={label}
        data-toolbar-item
        disabled={disabled}
        aria-pressed={pressed}
        onMouseDown={keepSelection}
      >
        {trigger}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
          <Popover.Popup className="lesson-ui le-fp">
            <Popover.Title className="le-h5">{label}</Popover.Title>
            {children}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Swatch({
  label,
  pressed,
  onSelect,
  children,
}: {
  label: string;
  pressed: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      onMouseDown={keepSelection}
      onClick={onSelect}
    >
      {children}
      {label}
    </button>
  );
}

export function CalloutOptions({
  current,
  onSelect,
}: {
  current: string;
  onSelect: (variant: CalloutVariant) => void;
}) {
  return (
    <div className="le-cl3" role="group" aria-label="Callout styles">
      {CALLOUT_VARIANTS.map((variant) => (
        <button
          key={variant}
          type="button"
          className="le-co-o lx-co-tone"
          data-k={variant}
          aria-pressed={current === variant}
          onMouseDown={keepSelection}
          onClick={() => {
            onSelect(variant);
          }}
        >
          <LessonIcon name={CALLOUT_ICONS[variant]} />
          {CALLOUT_LABELS[variant]}
        </button>
      ))}
    </div>
  );
}

export function RichTextToolbar({ editor, disabled }: { editor: Editor; disabled: boolean }) {
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<PopoverKind | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      active: Object.fromEntries(
        Object.entries(TOOLBAR_ITEMS).map(([key, item]: [string, ToolbarItem]) => [
          key,
          item.active ? e.isActive(...item.active) : false,
        ]),
      ),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      color: getStringAttribute(e, 'textStyle', 'color') ?? '',
      highlight: e.isActive('highlight') ? (getStringAttribute(e, 'highlight', 'color') ?? '') : '',
      alignment:
        getStringAttribute(e, 'paragraph', 'textAlign') ??
        getStringAttribute(e, 'heading', 'textAlign') ??
        'left',
      callout: e.isActive('callout') ? (getStringAttribute(e, 'callout', 'variant') ?? '') : '',
      link: e.isActive('link'),
      textStyle: e.isActive('heading', { level: 1 })
        ? '1'
        : e.isActive('heading', { level: 2 })
          ? '2'
          : e.isActive('heading', { level: 3 })
            ? '3'
            : 'p',
    }),
  });

  const popoverProps = (kind: PopoverKind) => ({
    open: open === kind,
    onOpenChange: (next: boolean) => {
      setOpen(next ? kind : null);
    },
    disabled,
  });

  const run = (key: keyof typeof TOOLBAR_ITEMS) => {
    if (disabled) return;
    TOOLBAR_ITEMS[key].run(editor.chain().focus()).run();
  };
  const action = (key: keyof typeof TOOLBAR_ITEMS) => {
    const item = TOOLBAR_ITEMS[key];
    const enabled = key === 'undo' ? state.canUndo : key === 'redo' ? state.canRedo : true;
    return (
      <ToolButton
        key={key}
        label={item.label}
        icon={item.icon}
        pressed={item.active ? state.active[key] : undefined}
        disabled={disabled || !enabled}
        onClick={() => {
          run(key);
        }}
      />
    );
  };

  const setCallout = (variant: CalloutVariant) => {
    const chain = editor.chain().focus();
    if (editor.isActive('callout')) chain.updateAttributes('callout', { variant }).run();
    else chain.wrapIn('callout', { variant }).run();
    setOpen(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      setOpen(null);
      setMoreOpen(false);
      return;
    }
    if (!(event.target instanceof HTMLElement) || !event.target.hasAttribute('data-toolbar-item')) {
      return;
    }
    const items = Array.from(
      toolbarRef.current?.querySelectorAll<HTMLElement>('[data-toolbar-item]:not(:disabled)') ?? [],
    ).filter((item) => {
      // Narrow toolbars hide whole groups with container queries; skip those buttons.
      const group = item.closest<HTMLElement>('.le-wide, .le-ur');
      return !group || getComputedStyle(group).display !== 'none';
    });
    const current = items.indexOf(event.target);
    const next =
      event.key === 'ArrowRight'
        ? (current + 1) % items.length
        : event.key === 'ArrowLeft'
          ? (current - 1 + items.length) % items.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? items.length - 1
              : -1;
    if (current < 0 || next < 0) return;
    event.preventDefault();
    items[next]?.focus();
  };

  const colorBar = state.color
    ? TEXT_COLOR_SWATCHES[state.color as keyof typeof TEXT_COLOR_SWATCHES]
    : undefined;
  const calloutPopover = (kind: 'callout' | 'calloutMore') => (
    <ToolPopover
      {...popoverProps(kind)}
      label="Callout box"
      trigger={<LessonIcon name="callout" />}
    >
      <CalloutOptions current={state.callout} onSelect={setCallout} />
    </ToolPopover>
  );

  return (
    <div
      ref={toolbarRef}
      role="toolbar"
      aria-label="Text formatting"
      className="le-tb"
      onKeyDown={onKeyDown}
    >
      <select
        aria-label="Text style"
        data-toolbar-item
        disabled={disabled}
        value={state.textStyle}
        onChange={(event) => {
          const level = Number(event.target.value);
          const chain = editor.chain().focus();
          if (level === 1 || level === 2 || level === 3) chain.setHeading({ level }).run();
          else chain.setParagraph().run();
        }}
      >
        {TEXT_STYLES.map((style) => (
          <option key={style.value} value={style.value}>
            {style.label}
          </option>
        ))}
      </select>
      <i className="le-dv" aria-hidden="true" />
      {action('bold')}
      {action('italic')}
      {action('underline')}
      <ToolPopover
        {...popoverProps('color')}
        label="Text colour"
        trigger={
          <span className="le-ta" style={{ '--cur': colorBar } as CSSProperties}>
            A<i />
          </span>
        }
      >
        <div className="le-sw" role="group" aria-label="Text colour options">
          <Swatch
            label="Default"
            pressed={!state.color}
            onSelect={() => {
              editor.chain().focus().unsetColor().run();
              setOpen(null);
            }}
          >
            <b style={{ color: 'var(--lx-ink)' }}>A</b>
          </Swatch>
          {Object.entries(TEXT_COLOR_SWATCHES).map(([name, color]) => (
            <Swatch
              key={name}
              label={name[0].toUpperCase() + name.slice(1)}
              pressed={state.color === name}
              onSelect={() => {
                editor.chain().focus().setColor(name).run();
                setOpen(null);
              }}
            >
              <b style={{ color }}>A</b>
            </Swatch>
          ))}
        </div>
      </ToolPopover>
      <ToolPopover
        {...popoverProps('highlight')}
        label="Highlight"
        trigger={<LessonIcon name="highlight" />}
      >
        <div className="le-sw" role="group" aria-label="Highlight options">
          {Object.entries(HIGHLIGHT_SWATCHES).map(([name, color]) => (
            <Swatch
              key={name}
              label={name[0].toUpperCase() + name.slice(1)}
              pressed={state.highlight === name}
              onSelect={() => {
                editor.chain().focus().setHighlight({ color: name }).run();
                setOpen(null);
              }}
            >
              <b style={{ background: color, borderColor: 'transparent' }} />
            </Swatch>
          ))}
          <Swatch
            label="None"
            pressed={!state.highlight}
            onSelect={() => {
              editor.chain().focus().unsetHighlight().run();
              setOpen(null);
            }}
          >
            <b className="le-none" />
          </Swatch>
        </div>
      </ToolPopover>
      <i className="le-dv" aria-hidden="true" />
      {action('bulletList')}
      {action('taskList')}
      <ToolPopover
        {...popoverProps('link')}
        label="Link"
        pressed={state.link}
        trigger={<LessonIcon name="link" />}
      >
        <LinkForm
          editor={editor}
          onClose={() => {
            setOpen(null);
          }}
        />
      </ToolPopover>
      <i className="le-dv le-wide" aria-hidden="true" />
      <span className="le-gp le-wide">
        {calloutPopover('callout')}
        {action('table')}
        {action('codeBlock')}
      </span>
      <button
        type="button"
        className="le-more"
        aria-label="More options"
        data-tip="More options"
        aria-expanded={moreOpen}
        data-toolbar-item
        disabled={disabled}
        onMouseDown={keepSelection}
        onClick={() => {
          setMoreOpen((current) => !current);
        }}
      >
        <LessonIcon name="more" />
      </button>
      <span className="le-ur">
        {action('undo')}
        {action('redo')}
      </span>
      {moreOpen && (
        <div className="le-xt">
          <span className="le-gp" role="group" aria-label="More text options">
            <small>Text</small>
            {action('strike')}
            {action('superscript')}
            {action('subscript')}
            {action('inlineCode')}
            {action('clear')}
          </span>
          <span className="le-gp" role="group" aria-label="Text alignment">
            <small>Align</small>
            {ALIGNMENTS.map(({ label, value, icon }) => (
              <ToolButton
                key={value}
                label={label}
                icon={icon}
                pressed={state.alignment === value}
                disabled={disabled}
                onClick={() => {
                  editor.chain().focus().setTextAlign(value).run();
                }}
              />
            ))}
          </span>
          <span className="le-gp" role="group" aria-label="Insert options">
            <small>Insert</small>
            {action('orderedList')}
            {calloutPopover('calloutMore')}
            {action('quote')}
            {action('codeBlock')}
            {action('table')}
            {action('divider')}
          </span>
        </div>
      )}
    </div>
  );
}
