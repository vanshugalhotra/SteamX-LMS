import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { AssignmentStudentPreview } from './AssignmentStudentPreview';

it('shows the character limit and that a question is required, like the student page', () => {
  render(
    <AssignmentStudentPreview
      title="Quiz"
      description=""
      rubric={null}
      items={[{ type: 'TEXT', prompt: 'Explain', config: { maxLength: 2000 } }]}
    />,
  );
  expect(screen.getByText('Written answer · Required')).toBeInTheDocument();
  expect(screen.getByText('0 / 2,000 characters')).toBeInTheDocument();
});
