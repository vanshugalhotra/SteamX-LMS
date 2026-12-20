import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { createStudent, createTeacher } from './api';

vi.mock('@/lib/api-client', () => ({ apiFetch: vi.fn() }));

beforeEach(() => {
  vi.mocked(apiFetch).mockReset();
});

describe('user creation API', () => {
  it('sends the client id when creating a teacher', async () => {
    const payload = {
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: 'Taylor Teacher',
      password: 'Password123',
      schoolId: 'school-1',
    };

    await createTeacher(payload);

    expect(apiFetch).toHaveBeenCalledWith('/users/teachers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  });

  it('sends the client id when creating a student', async () => {
    const payload = {
      id: '550e8400-e29b-41d4-a716-446655440001',
      name: 'Sam Student',
      password: 'Password123',
      classSectionId: 'section-1',
    };

    await createStudent(payload);

    expect(apiFetch).toHaveBeenCalledWith('/users/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  });
});
