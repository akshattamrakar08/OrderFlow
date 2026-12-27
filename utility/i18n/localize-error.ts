import { I18nContext } from 'nestjs-i18n';
import type { SystemError } from '../errors';
import { EN_US_ERROR_MESSAGES } from './en-us-error-messages.constant';
import { ERROR_MESSAGES_NAMESPACE } from './error-messages.loader';

export function localizeError(error: SystemError): SystemError {
  const context = I18nContext.current();
  const message = context
    ? context.translate(`${ERROR_MESSAGES_NAMESPACE}.${error.code}`)
    : EN_US_ERROR_MESSAGES[error.code];
  return { ...error, message };
}
