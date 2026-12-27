import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWK } from 'jose';
import { ERROR_CODE } from '../errors';
import { TOKEN_USE } from './auth.enum';
import { JwtVerifier } from './jwt-verifier';

const ISSUER = 'http://localhost:4566/pool';
const CLIENT_ID = 'client-1';

async function setup() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
  const sign = (
    claims: Record<string, unknown>,
    options: { issuer?: string; expiresIn?: string } = {},
  ) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject('sub-1')
      .setIssuer(options.issuer ?? ISSUER)
      .setIssuedAt()
      .setExpirationTime(options.expiresIn ?? '5m')
      .sign(privateKey);
  const verifier = new JwtVerifier({
    issuer: ISSUER,
    clientId: CLIENT_ID,
    tokenUse: TOKEN_USE.ACCESS,
    keys: createLocalJWKSet({ keys: [jwk] }),
  });
  return { sign, verifier };
}

describe('JwtVerifier', () => {
  const access = { token_use: 'access', client_id: CLIENT_ID, 'cognito:groups': ['customer'] };

  it('returns the subject and groups of a valid access token', async () => {
    const { sign, verifier } = await setup();
    await expect(verifier.verify(await sign(access))).resolves.toEqual({
      subject: 'sub-1',
      groups: ['customer'],
    });
  });

  it('returns no groups when the token has none', async () => {
    const { sign, verifier } = await setup();
    const withoutGroups = { token_use: access.token_use, client_id: access.client_id };
    await expect(verifier.verify(await sign(withoutGroups))).resolves.toMatchObject({ groups: [] });
  });

  it('rejects an expired token with its own code', async () => {
    const { sign, verifier } = await setup();
    await expect(verifier.verify(await sign(access, { expiresIn: '-1m' }))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_EXPIRED,
    });
  });

  it.each([
    ['another issuer', access, { issuer: 'http://evil.example/pool' }],
    ['an id token used as an access token', { ...access, token_use: 'id' }, {}],
    ['another client', { ...access, client_id: 'other' }, {}],
  ])('rejects a token from %s', async (_name, claims, options) => {
    const { sign, verifier } = await setup();
    await expect(verifier.verify(await sign(claims, options))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_INVALID,
    });
  });

  it('rejects a token signed with a different key and garbage', async () => {
    const first = await setup();
    const second = await setup();
    await expect(first.verifier.verify(await second.sign(access))).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_INVALID,
    });
    await expect(first.verifier.verify('not-a-jwt')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_INVALID,
    });
  });
});
