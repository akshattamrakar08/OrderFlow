import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ResendConfirmationRequestDto {
  @ApiProperty({ example: 'ada@example.com', description: 'Email address or phone number.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(254)
  identifier!: string;
}
