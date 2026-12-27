import { ApiProperty } from '@nestjs/swagger';

export class SessionResponseDto {
  @ApiProperty({ example: 3600, description: 'Seconds until the access cookie expires.' })
  expiresInSeconds!: number;
}
