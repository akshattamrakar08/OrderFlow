import { HttpStatus } from '@nestjs/common';
import { ERROR_CODE } from '../enums/error.enum';

export const API_NAME = 'OrderFlow API';
export const API_VERSION = '0.0.1';
export const API_DESCRIPTION =
  'Event-driven order processing. Orders are accepted immediately and processed asynchronously.';

/** How each domain error is reported over HTTP. */
export const ERROR_HTTP_STATUS: Record<ERROR_CODE, HttpStatus> = {
  [ERROR_CODE.INVALID_REQUEST]: HttpStatus.BAD_REQUEST,
  [ERROR_CODE.NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ERROR_CODE.CONFLICT]: HttpStatus.CONFLICT,
  [ERROR_CODE.INTERNAL_ERROR]: HttpStatus.INTERNAL_SERVER_ERROR,
};
