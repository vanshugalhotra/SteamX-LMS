/**
 * Applies the shared password input validation and write-only Swagger schema.
 */
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_PASSWORD_CHARACTERS, MIN_PASSWORD_CHARACTERS } from '../validators/password-policy.js';

export const PASSWORD_INPUT_MAX_LENGTH = 128;

const NEW_PASSWORD_DESCRIPTION =
  `${MIN_PASSWORD_CHARACTERS}-${MAX_PASSWORD_CHARACTERS} characters with a lowercase letter, ` +
  'an uppercase letter, a number and a special character. No leading or trailing whitespace, ' +
  'not a common password, must not contain the SteamX ID. Violations return 400 PASSWORD_POLICY.';

type PasswordInputOptions = {
  minLength?: number;
  maxLength?: number;
  description?: string;
};

export function PasswordInput(options: PasswordInputOptions = {}): PropertyDecorator {
  return (target, propertyKey) => {
    const maxLength = options.maxLength ?? PASSWORD_INPUT_MAX_LENGTH;
    ApiProperty({
      minLength: options.minLength,
      maxLength,
      description: options.description,
      writeOnly: true,
    })(target, propertyKey);
    IsString()(target, propertyKey);
    IsNotEmpty()(target, propertyKey);
    MaxLength(maxLength)(target, propertyKey);
  };
}

/** A password being set. The full policy is enforced by PasswordService.hashNewPassword. */
export function NewPasswordInput(): PropertyDecorator {
  return PasswordInput({
    minLength: MIN_PASSWORD_CHARACTERS,
    maxLength: MAX_PASSWORD_CHARACTERS,
    description: NEW_PASSWORD_DESCRIPTION,
  });
}
