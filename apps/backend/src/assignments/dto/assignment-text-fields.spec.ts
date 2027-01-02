/** Title and description rules shared by assignment and template request DTOs, run as the global ValidationPipe does. */
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ASSIGNMENT_LIMITS } from '../blueprint/constants.js';
import {
  CreateAssignmentTemplateDto,
  UpdateAssignmentTemplateDto,
} from '../assignment-templates/dto/assignment-template-request.dto.js';
import {
  CreateDeliveryAssignmentDto,
  CreateDeliveryAssignmentFromTemplateDto,
  UpdateDeliveryAssignmentDto,
} from './delivery-assignment-request.dto.js';

type DtoClass = new () => object;

const COURSE_ID = '00000000-0000-4000-8000-000000000001';
const TEMPLATE_ID = '00000000-0000-4000-8000-000000000002';
const MODULE_ID = '00000000-0000-4000-8000-000000000003';

// Smallest valid body for each DTO, apart from the field under test.
const REQUIRED_TITLE: [string, DtoClass, Record<string, unknown>][] = [
  ['CreateDeliveryAssignmentDto', CreateDeliveryAssignmentDto, { moduleId: MODULE_ID }],
  ['CreateAssignmentTemplateDto', CreateAssignmentTemplateDto, { courseId: COURSE_ID }],
];
const OPTIONAL_TITLE: [string, DtoClass, Record<string, unknown>][] = [
  [
    'CreateDeliveryAssignmentFromTemplateDto',
    CreateDeliveryAssignmentFromTemplateDto,
    { templateId: TEMPLATE_ID },
  ],
  ['UpdateDeliveryAssignmentDto', UpdateDeliveryAssignmentDto, {}],
  ['UpdateAssignmentTemplateDto', UpdateAssignmentTemplateDto, {}],
];
const ALL = [...REQUIRED_TITLE, ...OPTIONAL_TITLE];

async function check(dto: DtoClass, body: Record<string, unknown>) {
  const instance = plainToInstance(dto, body) as Record<string, unknown>;
  const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
  return {
    instance,
    failed: Object.fromEntries(
      errors.map((error) => [error.property, Object.keys(error.constraints ?? {})]),
    ),
  };
}

describe('assignment title and description rules', () => {
  describe.each(ALL)('%s', (_name, dto, base) => {
    const title = (value: unknown) => check(dto, { ...base, title: value });
    const description = (value: unknown) =>
      check(dto, { ...base, title: 'Valid', description: value });

    it('trims the title and accepts it at the max length', async () => {
      const atMax = 't'.repeat(ASSIGNMENT_LIMITS.titleMaxLength);
      const result = await title(`  ${atMax}  `);
      expect(result.failed).toEqual({});
      expect(result.instance.title).toBe(atMax);
    });

    it('rejects a title over the max length, blank after trim, or not a string', async () => {
      const over = 't'.repeat(ASSIGNMENT_LIMITS.titleMaxLength + 1);
      expect((await title(over)).failed).toEqual({ title: ['maxLength'] });
      expect((await title('   ')).failed).toEqual({ title: ['isNotEmpty'] });
      expect((await title(123)).failed).toEqual({ title: ['maxLength', 'isString'] });
    });

    it('rejects a null title', async () => {
      expect((await title(null)).failed).toEqual({
        title: ['maxLength', 'isNotEmpty', 'isString'],
      });
    });

    it('trims the description, accepts null or omission, and caps its length', async () => {
      const atMax = 'd'.repeat(ASSIGNMENT_LIMITS.descriptionMaxLength);
      const trimmed = await description(`  ${atMax}  `);
      expect(trimmed.failed).toEqual({});
      expect(trimmed.instance.description).toBe(atMax);
      expect((await description(null)).failed).toEqual({});
      expect((await check(dto, { ...base, title: 'Valid' })).failed).toEqual({});
      expect((await description(`${atMax}d`)).failed).toEqual({ description: ['maxLength'] });
      expect((await description(5)).failed).toEqual({ description: ['maxLength', 'isString'] });
    });
  });

  it.each(REQUIRED_TITLE)('%s requires a title', async (_name, dto, base) => {
    expect((await check(dto, base)).failed).toEqual({
      title: ['maxLength', 'isNotEmpty', 'isString'],
    });
  });

  it.each(OPTIONAL_TITLE)('%s accepts an omitted title', async (_name, dto, base) => {
    expect((await check(dto, base)).failed).toEqual({});
  });
});

describe('assignment due date rule', () => {
  it.each([
    [
      'CreateDeliveryAssignmentDto',
      CreateDeliveryAssignmentDto,
      { title: 'T', moduleId: MODULE_ID },
    ],
    [
      'CreateDeliveryAssignmentFromTemplateDto',
      CreateDeliveryAssignmentFromTemplateDto,
      { templateId: TEMPLATE_ID },
    ],
    ['UpdateDeliveryAssignmentDto', UpdateDeliveryAssignmentDto, {}],
  ] as [string, DtoClass, Record<string, unknown>][])('%s', async (_name, dto, base) => {
    const dueAt = (value: unknown) => check(dto, { ...base, dueAt: value });

    for (const valid of [
      '2026-12-31T23:59:59.000Z',
      '2026-12-31T23:59:59+05:30',
      '2026-12-31',
      null,
    ]) {
      expect((await dueAt(valid)).failed).toEqual({});
    }
    // Valid ISO 8601 week and ordinal dates, but JavaScript cannot parse them.
    for (const invalid of ['2026-W10-1', '2026-060', '2026-02-30', 'tomorrow', 5]) {
      expect((await dueAt(invalid)).failed).toEqual({ dueAt: ['isDateString'] });
    }
  });
});
