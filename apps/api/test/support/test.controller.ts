import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { BigIntString } from '../../src/common/decorators/bigint-string.decorator';
import { ERROR_CODE } from '../../src/common/enums/error.enum';
import { DomainError } from '../../src/common/errors/domain.error';

export class EchoRequestDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @BigIntString()
  id!: number;
}

export class EchoResponseDto {
  @BigIntString()
  id!: number;

  name!: string;
}

/** Test-only endpoints that exercise validation, serialization and error handling. */
@Controller('test')
export class TestController {
  @Post('echo')
  echo(@Body() body: EchoRequestDto): EchoResponseDto {
    return Object.assign(new EchoResponseDto(), { id: body.id, name: body.name });
  }

  @Get('conflict')
  conflict(): never {
    throw new DomainError(ERROR_CODE.CONFLICT, 'already exists');
  }

  @Get('boom')
  boom(): never {
    throw new Error('connection to db failed, password=hunter2');
  }
}
