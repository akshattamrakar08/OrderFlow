import { ERROR_CODE } from '../errors';
import { EN_US_ERROR_MESSAGES } from './en-us-error-messages.constant';
import { ErrorMessagesLoader } from './error-messages.loader';
import { LOCALE } from './locale.enum';
import { localizeError } from './localize-error';

describe('error messages', () => {
  const codes = Object.values(ERROR_CODE).filter(
    (value): value is ERROR_CODE => typeof value === 'number',
  );

  it('has a non-empty English (US) message for every error code', () => {
    for (const code of codes) {
      expect(EN_US_ERROR_MESSAGES[code]).toEqual(expect.stringMatching(/\S/));
    }
  });

  it('is loaded as the only language, under the errors namespace', async () => {
    const loader = new ErrorMessagesLoader();
    expect(await loader.languages()).toEqual([LOCALE.EN_US]);
    const translations = await loader.load();
    expect(translations[LOCALE.EN_US]).toEqual({ errors: EN_US_ERROR_MESSAGES });
  });
});

describe('localizeError', () => {
  it('replaces the message with the English one for the code when there is no request language', () => {
    const error = { code: ERROR_CODE.NOT_FOUND, status: 404, message: 'order 7 not found' };
    expect(localizeError(error)).toEqual({
      ...error,
      message: EN_US_ERROR_MESSAGES[ERROR_CODE.NOT_FOUND],
    });
  });

  it('keeps everything else, details and trace id included', () => {
    const error = {
      code: ERROR_CODE.VALIDATION_FAILED,
      status: 400,
      message: 'x',
      details: [{ field: 'name', message: 'name must be a string' }],
      traceId: 'abc',
    };
    expect(localizeError(error)).toMatchObject({
      details: error.details,
      traceId: 'abc',
      status: 400,
    });
  });
});
