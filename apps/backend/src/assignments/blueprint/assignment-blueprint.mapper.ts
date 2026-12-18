/** Reads stored template JSON and assignment rows into the canonical validated blueprint shape. */
import { AssignmentBlueprintSchema } from './blueprint.schema.js';
import type { AssignmentBlueprint } from './blueprint.schema.js';

type BlueprintRecord = {
  allowResubmission: boolean;
  rubric: unknown;
  items: {
    type: string;
    prompt: string;
    config: unknown;
    options: { text: string; isCorrect: boolean }[];
  }[];
};

/**
 * Validates stored blueprint data with the canonical schema.
 * @throws Error (500) when stored data no longer matches the schema; that is a data bug, not user input.
 */
export function readAssignmentBlueprint(value: unknown): AssignmentBlueprint {
  const parsed = AssignmentBlueprintSchema.safeParse(value);
  if (!parsed.success) {
    throw new Error('Stored assignment blueprint is invalid.');
  }
  return parsed.data;
}

/** Converts ordered assignment rows to the same blueprint shape used by template validation. */
export function toAssignmentBlueprint(record: BlueprintRecord): AssignmentBlueprint {
  return readAssignmentBlueprint({
    allowResubmission: record.allowResubmission,
    rubric: record.rubric,
    items: record.items.map((item) => ({
      type: item.type,
      prompt: item.prompt,
      ...(item.config === null ? {} : { config: item.config }),
      ...(item.options.length === 0
        ? {}
        : {
            options: item.options.map(({ text, isCorrect }) => ({ text, isCorrect })),
          }),
    })),
  });
}
