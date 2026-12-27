import { I18nLoader, I18nTranslation } from 'nestjs-i18n';
import { EN_US_ERROR_MESSAGES } from './en-us-error-messages.constant';
import { LOCALE } from './locale.enum';

export const ERROR_MESSAGES_NAMESPACE = 'errors';

export class ErrorMessagesLoader extends I18nLoader {
  languages(): Promise<string[]> {
    return Promise.resolve(Object.values(LOCALE));
  }

  load(): Promise<I18nTranslation> {
    return Promise.resolve({
      [LOCALE.EN_US]: { [ERROR_MESSAGES_NAMESPACE]: { ...EN_US_ERROR_MESSAGES } },
    } as I18nTranslation);
  }
}
