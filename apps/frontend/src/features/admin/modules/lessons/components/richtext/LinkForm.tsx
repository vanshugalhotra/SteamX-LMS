import { useId, useState, type SyntheticEvent } from 'react';
import type { Editor } from '@tiptap/react';
import { normalizeLinkUrl } from './link';

const URL_PREFIX = 'https://';

/** Link address form shown in the toolbar's Link popover. */
export function LinkForm({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const id = useId();
  const errorId = `${id}-error`;
  const hasLink = editor.isActive('link');
  const [url, setUrl] = useState(() => {
    const href: unknown = editor.getAttributes('link').href;
    return typeof href === 'string' ? href : URL_PREFIX;
  });
  const [error, setError] = useState('');

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const href = normalizeLinkUrl(url === URL_PREFIX ? '' : url);
    if (!href) {
      setError('Enter a valid http, https or mailto link.');
      return;
    }
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !hasLink) {
      chain.insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] });
    } else {
      chain.extendMarkRange('link').setLink({ href });
    }
    chain.run();
    onClose();
  };

  return (
    <form onSubmit={submit}>
      <div className="le-lk">
        <label htmlFor={id} className="sr-only">
          Link address
        </label>
        <input
          id={id}
          type="url"
          className="le-in"
          value={url}
          autoFocus
          onFocus={(event) => {
            event.currentTarget.select();
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setUrl(event.target.value);
            setError('');
          }}
        />
        <button type="submit" className="lx-btn lx-btn-pr">
          {hasLink ? 'Update link' : 'Add link'}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className="le-err">
          {error}
        </p>
      )}
      {hasLink && (
        <button
          type="button"
          className="le-err cursor-pointer underline underline-offset-2"
          onClick={() => {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            onClose();
          }}
        >
          Remove link
        </button>
      )}
    </form>
  );
}
