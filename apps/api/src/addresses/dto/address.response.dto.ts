import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ADDRESS_TYPE } from '@datastore';
import { BigIntString } from '@utility/bigint';

export class AddressResponseDto {
  @BigIntString()
  id!: number;

  @ApiProperty() recipientName!: string;
  @ApiPropertyOptional({ nullable: true }) phoneNumber!: string | null;
  @ApiProperty() line1!: string;
  @ApiPropertyOptional({ nullable: true }) line2!: string | null;
  @ApiProperty() city!: string;
  @ApiPropertyOptional({ nullable: true }) stateRegion!: string | null;
  @ApiPropertyOptional({ nullable: true }) postalCode!: string | null;
  @ApiProperty({ example: 'US' }) countryCode!: string;
  @ApiProperty({ enum: ADDRESS_TYPE, enumName: 'AddressType' }) addressType!: ADDRESS_TYPE;
  @ApiProperty() isDefault!: boolean;
}
