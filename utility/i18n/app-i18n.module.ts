import { AcceptLanguageResolver, HeaderResolver, I18nModule } from 'nestjs-i18n';
import { HTTP_HEADER } from '../http/http-header.enum';
import { DEFAULT_LOCALE } from './locale.constant';
import { ErrorMessagesLoader } from './error-messages.loader';

export const AppI18nModule = I18nModule.forRoot({
  fallbackLanguage: DEFAULT_LOCALE,
  fallbacks: { en: DEFAULT_LOCALE, 'en-*': DEFAULT_LOCALE },
  loader: ErrorMessagesLoader,
  resolvers: [{ use: HeaderResolver, options: [HTTP_HEADER.LANGUAGE] }, AcceptLanguageResolver],
  logging: false,
});
