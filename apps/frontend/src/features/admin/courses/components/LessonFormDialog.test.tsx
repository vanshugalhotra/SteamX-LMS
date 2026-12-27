import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { LessonFormDialog } from './LessonFormDialog';

it('stays open when Escape closes the audience confirmation', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  render(
    <LessonFormDialog
      lesson={{
        id: 'lesson-1',
        title: 'How plants make food',
        position: 1,
        status: 'ACTIVE',
        audience: 'STUDENT',
        releaseCount: 2,
        blockCount: 5,
      }}
      pending={false}
      onSave={vi.fn()}
      onClose={onClose}
    />,
  );
  await user.selectOptions(screen.getByRole('combobox', { name: 'Audience' }), 'TEACHER_ONLY');
  await user.click(screen.getByRole('button', { name: 'Save changes' }));

  // Escape makes the browser fire `close` on the top dialog, which React bubbles to the outer one.
  fireEvent(
    screen.getByRole('dialog', { name: 'Make “How plants make food” teachers only?' }),
    new Event('close'),
  );

  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole('combobox', { name: 'Audience' })).toHaveValue('TEACHER_ONLY');
});
