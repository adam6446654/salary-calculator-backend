import { ApiProperty } from '@nestjs/swagger';
import {
  Equals,
  IsBoolean,
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const PASSWORD_PATTERN = /^(?=.*[A-Z])(?=.*\d).{8,128}$/;

export class RegisterDto {
  @ApiProperty({ example: 'jane@example.com' })
  @IsEmail()
  @MaxLength(255)
  public email!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: 'password must include an uppercase letter and a number' })
  public password!: string;

  @ApiProperty({
    example: true,
    description: 'Confirms acceptance of the current Terms and Privacy Policy.',
  })
  @IsBoolean()
  @Equals(true)
  public termsAccepted!: true;
}

export class LoginDto {
  @ApiProperty({ example: 'jane@example.com' })
  @IsEmail()
  public email!: string;

  @ApiProperty({ minLength: 1, maxLength: 128, writeOnly: true })
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  public password!: string;
}

export class EmailDto {
  @ApiProperty({ example: 'jane@example.com' })
  @IsEmail()
  public email!: string;
}

export class TokenDto {
  @ApiProperty({ minLength: 20, maxLength: 4000, writeOnly: true })
  @IsString()
  @MinLength(20)
  @MaxLength(4000)
  public token!: string;
}

export class ResetPasswordDto extends TokenDto {
  @ApiProperty({ minLength: 8, maxLength: 128, writeOnly: true })
  @IsString()
  @Matches(PASSWORD_PATTERN, { message: 'password must include an uppercase letter and a number' })
  public password!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ minLength: 1, maxLength: 128, writeOnly: true })
  @IsString()
  @MinLength(1)
  public currentPassword!: string;

  @ApiProperty({ minLength: 8, maxLength: 128, writeOnly: true })
  @IsString()
  @Matches(PASSWORD_PATTERN, {
    message: 'newPassword must include an uppercase letter and a number',
  })
  public newPassword!: string;
}
