import {
  computeMcqGrade,
  isSameSubmissionContent,
  validateSubmissionPayload,
} from './submission-rules.js';
import type { SubmissionItem } from './submission-rules.js';

const choiceItem = {
  id: 'choice',
  type: 'SINGLE_CHOICE',
  position: 1,
  prompt: 'Choose one.',
  config: null,
  options: [
    { id: 'choice-a', text: 'A', position: 1 },
    { id: 'choice-b', text: 'B', position: 2 },
  ],
} as SubmissionItem;

const textItem = {
  id: 'text',
  type: 'TEXT',
  position: 1,
  prompt: 'Write.',
  config: { maxLength: 5 },
  options: [],
} as SubmissionItem;

describe('validateSubmissionPayload', () => {
  it('normalizes option answers and trims text answers', () => {
    expect(
      validateSubmissionPayload(
        [choiceItem, textItem],
        [
          { itemId: 'text', answerText: '  hello  ' },
          { itemId: 'choice', selectedOptionId: 'choice-a' },
        ],
      ),
    ).toEqual({
      answers: [
        { itemId: 'choice', selectedOptionId: 'choice-a', answerText: null },
        { itemId: 'text', selectedOptionId: null, answerText: 'hello' },
      ],
      problems: [],
    });
  });

  it.each([
    ['missing choice option', [{ itemId: 'choice' }], 'selectedOptionRequired'],
    [
      'option from another item',
      [{ itemId: 'choice', selectedOptionId: 'foreign-option' }],
      'selectedOptionInvalid',
    ],
    [
      'text on a choice item',
      [{ itemId: 'choice', selectedOptionId: 'choice-a', answerText: 'no' }],
      'answerTextNotAllowed',
    ],
    ['empty text', [{ itemId: 'text', answerText: '  ' }], 'answerTextRequired'],
    ['long text', [{ itemId: 'text', answerText: '123456' }], 'answerTextTooLong'],
  ])('reports %s', (_case, answers, rule) => {
    expect(validateSubmissionPayload([choiceItem, textItem], answers).problems).toContainEqual({
      itemId:
        rule === 'selectedOptionRequired' ||
        rule === 'selectedOptionInvalid' ||
        rule === 'answerTextNotAllowed'
          ? 'choice'
          : 'text',
      rule,
    });
  });

  it('rejects HTML in an otherwise valid plain-text response', () => {
    const longTextItem = { ...textItem, config: { maxLength: 20 } } as SubmissionItem;
    expect(
      validateSubmissionPayload([longTextItem], [{ itemId: 'text', answerText: '<p>x</p>' }])
        .problems,
    ).toContainEqual({ itemId: 'text', rule: 'answerTextMustBePlainText' });
  });

  it.each(['</div>', 'a<br/>b', '<a href="x">link</a>', 'x <IMG src=y>'])(
    'rejects the HTML tag in %s',
    (answerText) => {
      const longTextItem = { ...textItem, config: { maxLength: 50 } } as SubmissionItem;
      expect(
        validateSubmissionPayload([longTextItem], [{ itemId: 'text', answerText }]).problems,
      ).toContainEqual({ itemId: 'text', rule: 'answerTextMustBePlainText' });
    },
  );

  it('accepts comparison signs that are not tags', () => {
    const longTextItem = { ...textItem, config: { maxLength: 50 } } as SubmissionItem;
    expect(
      validateSubmissionPayload([longTextItem], [{ itemId: 'text', answerText: 'a < b and c > d' }])
        .problems,
    ).toEqual([]);
  });

  // One student must not be able to block the event loop: the old pattern backtracked O(n^2) on
  // unclosed "<a" runs, ~4.6 s for this payload.
  it('checks 50 maximum-length unclosed-tag answers in linear time', () => {
    const maxItem = { ...textItem, config: { maxLength: 20_000 } } as SubmissionItem;
    const answers = Array.from({ length: 50 }, () => ({
      itemId: 'text',
      answerText: '<a'.repeat(10_000),
    }));

    const startedAt = performance.now();
    validateSubmissionPayload([maxItem], answers);

    expect(performance.now() - startedAt).toBeLessThan(500);
  });

  it('collects several invalid item problems together with their item IDs', () => {
    const result = validateSubmissionPayload(
      [choiceItem, textItem],
      [
        { itemId: 'foreign', answerText: 'x' },
        { itemId: 'choice', selectedOptionId: 'wrong' },
        { itemId: 'choice', selectedOptionId: 'choice-a' },
        { itemId: 'text', answerText: '' },
      ],
    );

    expect(result.problems).toEqual(
      expect.arrayContaining([
        { itemId: 'foreign', rule: 'unknownItem' },
        { itemId: 'choice', rule: 'duplicateItem' },
        { itemId: 'choice', rule: 'selectedOptionInvalid' },
        { itemId: 'text', rule: 'answerTextRequired' },
      ]),
    );
  });

  it('rejects an answer sent for a FILE_UPLOAD item instead of dropping it', () => {
    const fileItem = {
      id: 'file',
      type: 'FILE_UPLOAD',
      position: 2,
      prompt: 'Upload.',
      config: { maxFiles: 1, maxSizeMb: 1, allowedTypes: ['PDF'] },
      options: [],
    } as SubmissionItem;

    expect(
      validateSubmissionPayload([fileItem], [{ itemId: 'file', answerText: 'not a file' }]),
    ).toEqual({ answers: [], problems: [{ itemId: 'file', rule: 'fileUploadAnswerNotAllowed' }] });
    expect(validateSubmissionPayload([fileItem], [])).toEqual({ answers: [], problems: [] });
  });

  it('requires every assignment item and rejects answer selection for TEXT items', () => {
    expect(validateSubmissionPayload([choiceItem, textItem], []).problems).toEqual([
      { itemId: 'choice', rule: 'required' },
      { itemId: 'text', rule: 'required' },
    ]);
    expect(
      validateSubmissionPayload(
        [textItem],
        [{ itemId: 'text', answerText: 'ok', selectedOptionId: 'choice-a' }],
      ).problems,
    ).toContainEqual({ itemId: 'text', rule: 'selectedOptionNotAllowed' });
  });
});

describe('isSameSubmissionContent', () => {
  const answers = [
    { itemId: 'text', selectedOptionId: null, answerText: 'hello' },
    { itemId: 'choice', selectedOptionId: 'choice-a', answerText: null },
  ];

  it('ignores order and surrounding text whitespace', () => {
    expect(
      isSameSubmissionContent([{ ...answers[0]!, answerText: ' hello ' }, answers[1]!], answers),
    ).toBe(true);
  });

  it('detects an option change', () => {
    expect(
      isSameSubmissionContent(answers, [
        answers[0]!,
        { ...answers[1]!, selectedOptionId: 'choice-b' },
      ]),
    ).toBe(false);
  });
});

describe('computeMcqGrade', () => {
  it.each([
    [3, 3, { percent: 100, level: '4+', letter: 'A+' }],
    [2, 3, { percent: 66.67, level: '2', letter: 'C' }],
    [0, 4, { percent: 0, level: 'R', letter: 'F' }],
  ])('maps %s of %s correctly', (correct, total, expected) => {
    expect(computeMcqGrade(correct, total)).toEqual(expected);
  });
});
