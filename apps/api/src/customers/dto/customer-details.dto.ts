import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsISO4217CurrencyCode,
  IsOptional,
  Matches,
  MaxLength,
} from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LOCALE_PATTERN = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const TIME_ZONES = Intl.supportedValuesOf('timeZone');

export class CustomerDetailsDto {
  @ApiPropertyOptional({ example: '1990-04-12', description: 'YYYY-MM-DD' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'dateOfBirth must be a date in the form YYYY-MM-DD' })
  dateOfBirth?: string;

  @ApiPropertyOptional({ example: 'en-US' })
  @IsOptional()
  @Matches(LOCALE_PATTERN, { message: 'locale must be a language tag such as en-US' })
  @MaxLength(16)
  locale?: string;

  @ApiPropertyOptional({ example: 'USD' })
  @IsOptional()
  @IsISO4217CurrencyCode()
  currencyCode?: string;

  @ApiPropertyOptional({ example: 'America/New_York' })
  @IsOptional()
  @IsIn(TIME_ZONES, { message: 'timeZone must be an IANA time zone such as Europe/Berlin' })
  timeZone?: string;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  marketingOptIn?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  notifyByEmail?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  notifyBySms?: boolean;
}
