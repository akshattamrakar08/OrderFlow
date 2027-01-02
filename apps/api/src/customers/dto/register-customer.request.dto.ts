import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { CustomerDetailsDto } from './customer-details.dto';

const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

export class RegisterCustomerRequestDto extends CustomerDetailsDto {
  @ApiProperty({ example: 'ada@example.com', description: 'The confirmation code is sent here.' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiPropertyOptional({ example: '+14155550123', description: 'E.164.' })
  @IsOptional()
  @Matches(E164_PATTERN, { message: 'phoneNumber must be in E.164 form, for example +14155550123' })
  phoneNumber?: string;

  @ApiProperty({ example: 'correct-horse-9', minLength: 10 })
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'Ada Lovelace' })
  @IsString()
  @IsNotEmpty()
  @Length(1, 200)
  fullName!: string;
}
