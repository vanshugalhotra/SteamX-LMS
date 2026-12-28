import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AsyncSelect } from './async-select';

describe('AsyncSelect', () => {
  it('omits excluded values from the selectable options', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const useSearch = () => ({
      options: [
        { value: 'teacher-1', label: 'Already assigned' },
        { value: 'teacher-2', label: 'Available teacher' },
      ],
      isPending: false,
      isError: false,
    });

    render(
      <AsyncSelect
        aria-label="Search teachers"
        value=""
        onChange={onChange}
        useSearch={useSearch}
        excludeValues={['teacher-1']}
      />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Search teachers' }));

    expect(screen.queryByRole('option', { name: 'Already assigned' })).not.toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Available teacher' })).toBeInTheDocument();
  });

  it('reports the selected option without changing existing selection behavior', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSelectOption = vi.fn();
    const option = { value: 'student-1', label: 'Ada Student', description: 'STU-001' };
    const useSearch = () => ({ options: [option], isPending: false, isError: false });

    render(
      <AsyncSelect
        aria-label="Search students"
        value=""
        onChange={onChange}
        onSelectOption={onSelectOption}
        useSearch={useSearch}
      />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Search students' }));
    await user.click(screen.getByRole('option', { name: 'Ada Student STU-001' }));

    expect(onChange).toHaveBeenCalledWith('student-1');
    expect(onSelectOption).toHaveBeenCalledWith(option);
  });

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

  it('says when there are more matches, and uses its own empty text', async () => {
    const user = userEvent.setup();
    const props = {
      'aria-label': 'Teacher',
      value: '',
      onChange: vi.fn(),
      emptyText: 'No active teacher found.',
    };
    const { rerender } = render(
      <AsyncSelect
        {...props}
        useSearch={() => ({
          options: [{ value: 't1', label: 'Ava Rivers' }],
          isPending: false,
          isError: false,
          total: 51,
        })}
      />,
    );
    await user.click(screen.getByRole('combobox', { name: 'Teacher' }));
    expect(
      screen.getByText('Showing 1 of 51. Keep typing.', { selector: 'li' }),
    ).toBeInTheDocument();

    rerender(
      <AsyncSelect
        {...props}
        useSearch={() => ({ options: [], isPending: false, isError: false, total: 0 })}
      />,
    );
    expect(screen.getByText('No active teacher found.', { selector: 'li' })).toBeInTheDocument();
  });

  it('shows the label of a value set from outside and lets the user clear it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <AsyncSelect
        aria-label="Filter by school"
        value="school-1"
        initialLabel="Greenfield"
        onChange={onChange}
        useSearch={() => ({ options: [], isPending: false, isError: false })}
      />,
    );
    const combobox = screen.getByRole('combobox', { name: 'Filter by school' });
    expect(combobox).toHaveValue('Greenfield');

    await user.click(screen.getByRole('button', { name: 'Clear Filter by school' }));

    expect(onChange).toHaveBeenCalledWith('');
    expect(combobox).toHaveFocus();
  });
});
