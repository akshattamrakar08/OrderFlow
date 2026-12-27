import { ApiProperty } from '@nestjs/swagger';
import { BigIntString } from '../bigint';

export class AddResponseDto {
  @BigIntString()
  id!: number;

  @ApiProperty({ example: true })
  status!: boolean;
}

export class UpdateResponseDto {
  @ApiProperty({ example: true })
  status!: boolean;
}

export class DeleteResponseDto {
  @ApiProperty({ example: true })
  status!: boolean;
}
