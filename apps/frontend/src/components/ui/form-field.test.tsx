import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AsyncSelect } from './async-select';
import { FormField } from './form-field';

it('names the clear button after the field', () => {
  render(
    <FormField label="School" required>
      {(control) => (
        <AsyncSelect
          {...control}
          value="school-1"
          initialLabel="Greenfield"
          onChange={vi.fn()}
          useSearch={() => ({ options: [], isPending: false, isError: false })}
        />
      )}
    </FormField>,
  );

  expect(screen.getByRole('button', { name: 'Clear School' })).toBeInTheDocument();
});
