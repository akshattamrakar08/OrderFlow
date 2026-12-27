import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { USER_IDENTITY_STATUS } from '@datastore';
import { BigIntString } from '@utility/bigint';

export class CustomerResponseDto {
  @BigIntString()
  id!: number;

  @ApiProperty({ enum: USER_IDENTITY_STATUS, enumName: 'UserIdentityStatus' })
  status!: USER_IDENTITY_STATUS;

  @ApiPropertyOptional({ nullable: true }) email!: string | null;
  @ApiPropertyOptional({ nullable: true }) phoneNumber!: string | null;
  @ApiPropertyOptional({ nullable: true }) fullName!: string | null;
  @ApiPropertyOptional({ nullable: true, example: '1990-04-12' }) dateOfBirth!: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'en-US' }) locale!: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'USD' }) currencyCode!: string | null;
  @ApiPropertyOptional({ nullable: true, example: 'America/New_York' }) timeZone!: string | null;
  @ApiProperty() marketingOptIn!: boolean;
  @ApiProperty() notifyByEmail!: boolean;
  @ApiProperty() notifyBySms!: boolean;
}
