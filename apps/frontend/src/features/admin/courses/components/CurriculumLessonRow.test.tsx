import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import { PATHS } from '@/lib/paths';
import type { CourseOutlineLesson } from '../model/types';
import { CurriculumLessonRow } from './CurriculumLessonRow';

const draft: CourseOutlineLesson = {
  id: 'lesson-1',
  title: 'Ultrasonic sensors',
  position: 1,
  status: 'DRAFT',
  audience: 'STUDENT',
  releaseCount: 0,
  blockCount: 0,
};

function renderRow(lesson: CourseOutlineLesson) {
  render(
    <MemoryRouter>
      <ul>
        <CurriculumLessonRow
          lesson={lesson}
          moduleStatus="ACTIVE"
          index={0}
          count={1}
          reordering={false}
          onEdit={vi.fn()}
          isDropTarget={false}
          dropProps={{}}
          handleProps={{ onDragStart: vi.fn(), onDragEnd: vi.fn() }}
          onMoveTo={vi.fn()}
          onRequestStatus={vi.fn()}
          onRequestDelete={vi.fn()}
        />
      </ul>
    </MemoryRouter>,
  );
}

it('says how much content a lesson has and where students can see it', () => {
  renderRow({ ...draft, status: 'ACTIVE', releaseCount: 2, blockCount: 5 });
  expect(screen.getByText('5 blocks · Released in 2 deliveries')).toBeInTheDocument();
});

it('does not call a teachers-only lesson released, even when old releases remain', () => {
  renderRow({ ...draft, status: 'ACTIVE', audience: 'TEACHER_ONLY', releaseCount: 2 });
  expect(screen.getByText('Empty')).toBeInTheDocument();
  expect(screen.queryByText(/Released/)).not.toBeInTheDocument();
});

it('links the lesson title to the lesson editor', () => {
  renderRow(draft);
  expect(screen.getByRole('link', { name: 'Ultrasonic sensors' })).toHaveAttribute(
    'href',
    PATHS.admin.lessonEdit('lesson-1'),
  );
});
