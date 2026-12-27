import { render, screen } from '@testing-library/react';
import { TestRouter } from '@/test/TestRouter';
import { describe, expect, it, vi } from 'vitest';

const useAssignmentTemplate = vi.hoisted(() => vi.fn());
vi.mock('../queries', () => ({ useAssignmentTemplate }));
vi.mock('../components/AssignmentTemplateForm', () => ({
  AssignmentTemplateForm: () => <p>Template form</p>,
}));

import { AssignmentTemplateEditPage } from './AssignmentTemplateEditPage';

describe('AssignmentTemplateEditPage', () => {
  it('keeps the form when a background refetch fails', () => {
    useAssignmentTemplate.mockReturnValue({
      data: { id: 'template-1', title: 'Existing', status: 'DRAFT' },
      isPending: false,
      error: new Error('offline'),
      refetch: vi.fn(),
    });
    render(
      <TestRouter>
        <AssignmentTemplateEditPage />
      </TestRouter>,
    );
    expect(screen.getByText('Template form')).toBeInTheDocument();
  });
});
