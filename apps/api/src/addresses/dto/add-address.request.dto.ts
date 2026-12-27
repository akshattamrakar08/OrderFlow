import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ADDRESS_TYPE } from '@datastore';
import {
  IsBoolean,
  IsEnum,
  IsISO31661Alpha2,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const PHONE_PATTERN = /^\+[1-9]\d{6,14}$/;

export class AddAddressRequestDto {
  @ApiProperty({ example: 'Ada King' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  recipientName!: string;

  @ApiPropertyOptional({ example: '+14155550123' })
  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'phoneNumber must be in E.164 form, such as +14155550123' })
  phoneNumber?: string;

  @ApiProperty({ example: '1 Market Street' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  line1!: string;

  @ApiPropertyOptional({ example: 'Floor 4' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  line2?: string;

  @ApiProperty({ example: 'San Francisco' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  city!: string;

  @ApiPropertyOptional({ example: 'CA' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  stateRegion?: string;

  @ApiPropertyOptional({ example: '94105' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @ApiProperty({ example: 'US', description: 'ISO 3166-1 alpha-2' })
  @IsISO31661Alpha2()
  countryCode!: string;

  @ApiProperty({ enum: ADDRESS_TYPE, enumName: 'AddressType' })
  @IsEnum(ADDRESS_TYPE)
  addressType!: ADDRESS_TYPE;

  @ApiPropertyOptional({
    description: 'Make this the default address of its type; the first of a type is by default',
  })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
