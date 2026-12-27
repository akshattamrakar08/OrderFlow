import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, Length } from 'class-validator';
import { CustomerDetailsDto } from './customer-details.dto';

export class UpdateCustomerRequestDto extends CustomerDetailsDto {
  @ApiPropertyOptional({ example: 'Ada King' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @Length(1, 200)
  fullName?: string;
}
