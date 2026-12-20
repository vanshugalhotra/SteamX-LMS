/**
 * Optional body field that may be omitted but never sent as null.
 * Unlike @IsOptional(), null still runs the field's validators and is rejected,
 * so NOT NULL columns can't receive an explicit null from a client.
 */
import { ValidateIf } from 'class-validator';

export function IsDefinedIfPresent(): PropertyDecorator {
  return ValidateIf((_object, value: unknown) => value !== undefined);
}
