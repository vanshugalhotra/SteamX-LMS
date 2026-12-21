import { NewPasswordInput } from '../../common/decorators/password-input.decorator.js';

export class ResetPasswordDto {
  @NewPasswordInput()
  newPassword!: string;
}
