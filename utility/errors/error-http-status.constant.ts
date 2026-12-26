import { HttpStatus } from '@nestjs/common';
import { ERROR_CODE } from './error.enum';

/** How each domain error is reported over HTTP. */
export const ERROR_HTTP_STATUS: Record<ERROR_CODE, HttpStatus> = {
  [ERROR_CODE.INVALID_REQUEST]: HttpStatus.BAD_REQUEST,
  [ERROR_CODE.NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ERROR_CODE.CONFLICT]: HttpStatus.CONFLICT,
  [ERROR_CODE.INTERNAL_ERROR]: HttpStatus.INTERNAL_SERVER_ERROR,
};
