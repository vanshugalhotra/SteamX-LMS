import {
  NewPasswordInput,
  PasswordInput,
} from '../../common/decorators/password-input.decorator.js';

export class ChangePasswordDto {
  @PasswordInput()
  currentPassword!: string;

  @NewPasswordInput()
  newPassword!: string;
}
