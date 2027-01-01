import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AsyncSelect } from './async-select';

describe('AsyncSelect', () => {
  it('ignores Enter while the options belong to an earlier search', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const option = { value: 'school-1', label: 'Ashford School' };
    const props = { 'aria-label': 'School', value: '', onChange };
    const result = { options: [option], isPending: false, isError: false };
    const { rerender } = render(
      <AsyncSelect {...props} useSearch={() => ({ ...result, isStale: true })} />,
    );

    await user.type(screen.getByRole('combobox', { name: 'School' }), 'Ash');
    await user.keyboard('{Enter}');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText('Searching…', { selector: 'li' })).toBeInTheDocument();

    rerender(<AsyncSelect {...props} useSearch={() => ({ ...result, isStale: false })} />);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('school-1');
  });

  // The API answers 400 to a longer search, which looks like a failed load.
  it('cuts pasted text to the longest search the API accepts', async () => {
    const user = userEvent.setup();
    const useSearch = vi.fn(() => ({ options: [], isPending: false, isError: false }));
    render(<AsyncSelect aria-label="School" value="" onChange={vi.fn()} useSearch={useSearch} />);

    await user.click(screen.getByRole('combobox', { name: 'School' }));
    await user.paste('a'.repeat(120));

    expect(useSearch).toHaveBeenLastCalledWith('a'.repeat(100), '');
  });
});
