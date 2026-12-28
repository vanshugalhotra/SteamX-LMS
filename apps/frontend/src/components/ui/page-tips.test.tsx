import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it } from 'vitest';
import { PageTips } from './page-tips';

it('shows the tips only after a click, and closes with Escape', async () => {
  const user = userEvent.setup();
  render(<PageTips tips={['Renew before the end date.']} />);
  expect(screen.queryByText('Renew before the end date.')).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Good to know' }));
  expect(await screen.findByRole('dialog', { name: 'Good to know' })).toHaveTextContent(
    'Renew before the end date.',
  );

  await user.keyboard('{Escape}');
  expect(screen.queryByText('Renew before the end date.')).not.toBeInTheDocument();
});
