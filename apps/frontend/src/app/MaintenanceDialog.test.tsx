import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';

const router = vi.hoisted(() => ({
  navigate: vi.fn(),
  revalidate: vi.fn(),
  state: { location: { pathname: '/', search: '' }, errors: null as object | null },
}));
vi.mock('./router', () => ({ router }));

import { apiFetch } from '@/lib/api-client';
import { MaintenanceDialog } from './MaintenanceDialog';
import { registerSessionHandlers } from './session-handlers';

const respond = (status: number, body: unknown) => {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
  );
};
const respondMaintenance = (endsAt: number | null, remainingSeconds: number | null) => {
  respond(503, { code: 'MAINTENANCE', details: { endsAt, remainingSeconds } });
};

function Page() {
  const [text, setText] = useState('');
  return (
    <>
      <textarea
        aria-label="Answer"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <MaintenanceDialog />
    </>
  );
}

/** Any API call made by the page, here one that opts out of the auth handlers, like login. */
const callApi = () =>
  act(async () => {
    await apiFetch('/anything', { skipAuthHandlers: true }).catch(() => undefined);
  });

afterEach(async () => {
  // The notice lives outside React: let the API answer so the next test starts without it.
  respond(200, {});
  const retry = screen.queryByRole('button', { name: 'Try again' });
  if (retry) await userEvent.click(retry);
  router.state.errors = null;
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('covers the page until the API answers again, and keeps what was typed', async () => {
  registerSessionHandlers();
  router.state.errors = {};
  render(<Page />);
  await userEvent.type(screen.getByLabelText('Answer'), 'my essay');

  respondMaintenance(null, null);
  await callApi();
  expect(screen.getByRole('dialog')).toHaveTextContent("We'll be back soon");
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();

  // Maintenance is off but the API is still starting.
  respond(502, {});
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeEnabled();

  // Signed out is a normal answer: the site is back.
  respond(401, {});
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => {
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  expect(screen.getByLabelText('Answer')).toHaveValue('my essay');
  expect(router.revalidate).toHaveBeenCalledOnce();
});

it('counts down from the time left, even when this computer has the wrong clock', async () => {
  registerSessionHandlers();
  render(<Page />);

  // 21:00 UTC is 2:30 am in India.
  respondMaintenance(Date.parse('2020-01-01T21:00:00Z'), 5400);
  await callApi();
  expect(screen.getByRole('timer')).toHaveTextContent(/^1:(30:00|29:5\d)$/);
  expect(screen.getByRole('dialog')).toHaveTextContent(/2:30\sam IST/i);

  respondMaintenance(Date.parse('2020-01-01T21:00:00Z'), 0);
  await callApi();
  expect(await screen.findByText(/longer than expected/)).toBeInTheDocument();
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
});

it('ignores other 503 errors', async () => {
  registerSessionHandlers();
  render(<Page />);
  respond(503, { code: 'DATABASE_UNAVAILABLE' });
  await callApi();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
