import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import type { ClientBlueprintItem } from '../model/blueprint';
import type { AssignmentDefaults } from '../model/types';
import { AssignmentBlueprintEditor } from './AssignmentBlueprintEditor';

const defaults = {
  limits: {
    maxItems: 50,
    promptMaxLength: 5000,
    options: { min: 2, max: 6, textMaxLength: 500 },
    text: { maxLength: 20000 },
    fileUpload: { minFiles: 1, maxFiles: 5, minSizeMb: 1, maxSizeMb: 25, allowedTypes: ['PDF'] },
  },
} as AssignmentDefaults;
const question = (prompt: string): ClientBlueprintItem => ({
  clientId: prompt || 'empty',
  type: 'TEXT',
  prompt,
  config: { maxLength: 500 },
});

function Harness() {
  const [items, setItems] = useState([question('First'), question('Second')]);
  return (
    <AssignmentBlueprintEditor
      items={items}
      onChange={setItems}
      defaults={defaults}
      busy={false}
      archived={false}
      errors={{}}
    />
  );
}

it('keeps the keyboard focus when questions are moved and removed', async () => {
  const user = userEvent.setup();
  render(<Harness />);

  // "Down" is disabled at the end of the list, so the focus goes to "up".
  await user.click(screen.getByRole('button', { name: 'Move question 1 down' }));
  expect(screen.getByRole('button', { name: 'Move question 2 up' })).toHaveFocus();

  await user.click(screen.getByRole('button', { name: 'Remove question 1' }));
  await user.click(screen.getByRole('button', { name: 'Remove' }));
  expect(screen.getByRole('textbox', { name: /^Question/ })).toHaveFocus();
  expect(screen.getByRole('textbox', { name: /^Question/ })).toHaveValue('First');

  await user.click(screen.getByRole('button', { name: 'Remove question 1' }));
  await user.click(screen.getByRole('button', { name: 'Remove' }));
  expect(screen.getByRole('heading', { name: 'Questions' })).toHaveFocus();
});
