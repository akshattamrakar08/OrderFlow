import { BEHAVIOUR_TYPE } from '@datastore';
import { DEFAULT_ACCESS_RULES } from './access-rules.constant';
import { ACCESS_MODE } from './access.enum';
import { findAccessRule, normalizePath } from './find-access-rule';

const modeOf = (method: string, path: string) =>
  findAccessRule(DEFAULT_ACCESS_RULES, method, path).mode;

describe('findAccessRule', () => {
  it.each([
    ['GET', '/health'],
    ['GET', '/health/ready'],
    ['GET', '/docs'],
    ['GET', '/docs-json'.replace('-json', '/swagger-ui.css')],
    ['POST', '/auth/login'],
    ['POST', '/auth/refresh'],
    ['POST', '/auth/logout'],
    ['POST', '/customers/register'],
    ['POST', '/customers/confirm'],
  ])('leaves %s %s open to everyone', (method, path) => {
    expect(modeOf(method, path)).toBe(ACCESS_MODE.PUBLIC);
  });

  it('limits the customer routes to customers', () => {
    for (const method of ['GET', 'PATCH', 'DELETE']) {
      expect(findAccessRule(DEFAULT_ACCESS_RULES, method, '/customers/me')).toEqual(
        expect.objectContaining({
          mode: ACCESS_MODE.AUTHENTICATED,
          personas: [BEHAVIOUR_TYPE.CUSTOMER],
        }),
      );
    }
  });

  it('no longer lets the old register path through without a session', () => {
    expect(modeOf('POST', '/customers')).toBe(ACCESS_MODE.AUTHENTICATED);
  });

  it('needs a signed-in user of any kind for everything else, including routes nobody has declared', () => {
    for (const [method, path] of [
      ['GET', '/orders'],
      ['POST', '/orders'],
      ['GET', '/nope'],
      ['GET', '/'],
      ['GET', '/customers'],
      ['POST', '/customers'],
      ['GET', '/customers/register'],
      ['GET', '/auth/login'],
      ['GET', '/customers/confirm'],
    ]) {
      const rule = findAccessRule(DEFAULT_ACCESS_RULES, method, path);
      expect({ path, mode: rule.mode, personas: rule.personas }).toEqual({
        path,
        mode: ACCESS_MODE.AUTHENTICATED,
        personas: undefined,
      });
    }
  });

  it('does not treat a longer name as the open prefix', () => {
    expect(modeOf('GET', '/healthy')).toBe(ACCESS_MODE.AUTHENTICATED);
    expect(modeOf('GET', '/documents')).toBe(ACCESS_MODE.AUTHENTICATED);
    expect(modeOf('POST', '/authentic')).toBe(ACCESS_MODE.AUTHENTICATED);
    expect(modeOf('GET', '/customers/me/anything')).toBe(ACCESS_MODE.AUTHENTICATED);
  });

  it('matches the way the router does: ignoring case, a trailing slash and doubled slashes', () => {
    expect(findAccessRule(DEFAULT_ACCESS_RULES, 'GET', '/Customers/ME').personas).toEqual([
      BEHAVIOUR_TYPE.CUSTOMER,
    ]);
    expect(findAccessRule(DEFAULT_ACCESS_RULES, 'GET', '/customers/me/').personas).toEqual([
      BEHAVIOUR_TYPE.CUSTOMER,
    ]);
    expect(findAccessRule(DEFAULT_ACCESS_RULES, 'GET', '//customers//me').personas).toEqual([
      BEHAVIOUR_TYPE.CUSTOMER,
    ]);
    expect(modeOf('post', '/AUTH/Login')).toBe(ACCESS_MODE.PUBLIC);
  });

  it('uses the first rule that matches', () => {
    const rules = [
      { path: '/a', match: 'PREFIX', mode: ACCESS_MODE.PUBLIC },
      { path: '/a/b', match: 'EXACT', mode: ACCESS_MODE.AUTHENTICATED },
    ] as never;
    expect(findAccessRule(rules, 'GET', '/a/b').mode).toBe(ACCESS_MODE.PUBLIC);
  });
});

describe('normalizePath', () => {
  it('lower-cases, collapses slashes and drops a trailing one, but keeps the root', () => {
    expect(normalizePath('/A//B/')).toBe('/a/b');
    expect(normalizePath('/')).toBe('/');
  });
});
