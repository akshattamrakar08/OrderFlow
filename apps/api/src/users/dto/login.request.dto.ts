import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginRequestDto {
  @ApiProperty({
    example: 'ada@example.com',
    description: 'Email address or phone number (+E.164).',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;

  @ApiProperty({ example: 'correct-horse-9' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
