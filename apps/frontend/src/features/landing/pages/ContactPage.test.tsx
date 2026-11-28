import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactPage } from './ContactPage';

const { submitContact } = vi.hoisted(() => ({
  submitContact: vi.fn(),
}));

vi.mock('../api/contact', () => ({
  submitContact,
  ContactSubmissionError: class ContactSubmissionError extends Error {},
}));

function renderPage() {
  return render(
    <MemoryRouter>
      <ContactPage />
    </MemoryRouter>,
  );
}

describe('ContactPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    submitContact.mockReset();
    submitContact.mockResolvedValue(undefined);
  });

  it('requires a name and at least one contact method', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Send message' }));

    expect(await screen.findByText('Please tell us your name.')).toBeInTheDocument();
    expect(screen.getByText('Please provide at least one contact method.')).toBeInTheDocument();
  });

  it('shows region-specific interests and submits a valid enquiry', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByRole('textbox', { name: 'Full Name *' }), 'Aarav Shah');
    await user.type(
      screen.getByRole('textbox', { name: 'Email Address (optional)' }),
      'aarav@example.com',
    );
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Institution / Organisation Name' }),
      'North Star School',
    );
    await user.click(screen.getByRole('radio', { name: 'Principal' }));
    await user.click(screen.getByRole('radio', { name: 'No' }));
    await user.click(screen.getByRole('radio', { name: 'India' }));
    await user.click(screen.getByText('Select one or more'));
    await user.click(screen.getByRole('checkbox', { name: 'General Enquiry' }));
    await user.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(screen.getByText('Thank you for reaching out.')).toBeInTheDocument();
    });
    expect(submitContact).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Aarav Shah',
        email: 'aarav@example.com',
        associatedWithInstitution: 'no',
        organisation: '',
        role: '',
        region: 'india',
        interests: ['General Enquiry'],
      }),
    );
  });

  it('updates interests when the region changes', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('radio', { name: 'Canada / United States' }));
    await user.click(screen.getByText('Select one or more'));
    expect(
      screen.getByRole('checkbox', { name: 'School Board Collaborations' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Composite Skill Lab' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Rest of the World' }));
    expect(screen.getByRole('checkbox', { name: 'Teacher Modules' })).toBeInTheDocument();
  });
});
