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
});
