/** Verifies stored blueprint JSON and assignment rows map to the canonical blueprint or are refused. */
import { readAssignmentBlueprint, toAssignmentBlueprint } from './assignment-blueprint.mapper.js';

const row = (overrides: Record<string, unknown> = {}) => ({
  allowResubmission: true,
  rubric: null,
  items: [
    {
      type: 'SINGLE_CHOICE',
      prompt: 'Choose one.',
      config: null,
      options: [
        { text: 'A', isCorrect: true },
        { text: 'B', isCorrect: false },
      ],
    },
    { type: 'TEXT', prompt: 'Explain.', config: { maxLength: 100 }, options: [] },
  ],
  ...overrides,
});

describe('toAssignmentBlueprint', () => {
  it('maps ordered rows, dropping null config and empty options', () => {
    expect(toAssignmentBlueprint(row())).toEqual({
      allowResubmission: true,
      rubric: null,
      items: [
        {
          type: 'SINGLE_CHOICE',
          prompt: 'Choose one.',
          options: [
            { text: 'A', isCorrect: true },
            { text: 'B', isCorrect: false },
          ],
        },
        { type: 'TEXT', prompt: 'Explain.', config: { maxLength: 100 } },
      ],
    });
  });

  it('refuses a stored row that no longer matches the schema', () => {
    expect(() => toAssignmentBlueprint(row({ rubric: [{ name: 'Only one' }] }))).toThrow();
  });
});

describe('readAssignmentBlueprint', () => {
  it('applies schema defaults and normalization when reading valid JSON', () => {
    expect(
      readAssignmentBlueprint({
        items: [{ type: 'TEXT', prompt: '  Explain your answer.  ' }],
        rubric: null,
      }),
    ).toEqual({
      items: [{ type: 'TEXT', prompt: 'Explain your answer.' }],
      rubric: null,
      allowResubmission: false,
    });
  });

  it.each([
    [
      'too many options',
      {
        items: [
          {
            type: 'SINGLE_CHOICE',
            prompt: 'Choose one.',
            options: Array.from({ length: 7 }, (_, index) => ({
              text: `Option ${index}`,
              isCorrect: index === 0,
            })),
          },
        ],
        rubric: null,
        allowResubmission: false,
      },
    ],
    [
      'unknown fields',
      {
        items: [],
        rubric: null,
        allowResubmission: false,
        extra: true,
      },
    ],
  ])('rejects invalid stored JSON (%s)', (_label, value) => {
    expect(() => readAssignmentBlueprint(value)).toThrow('Stored assignment blueprint is invalid.');
  });
});
