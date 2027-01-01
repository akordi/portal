import { describe, expect, it, vi } from 'vitest';
import readSession from '@/ssr/session';

const config = {
  authEnabled: true,
  sessionCookieName: 'akordi_session',
  authUrl: 'https://id.test',
  authInternalUrl: '',
};
const whoami = { id: 's1', identity: { id: 'u1', traits: { given_name: 'Anna' } } };
const answers = (status, body) =>
  vi.fn().mockResolvedValue({ ok: status === 200, status, json: async () => body });

describe('readSession', () => {
  it('passes only the session cookie on to Kratos and returns its answer', async () => {
    const request = answers(200, whoami);

    const session = await readSession({
      cookie: 'consent=yes; akordi_session=abc=def; _ga=1',
      config,
      request,
    });

    expect(session).toEqual(whoami);
    expect(request).toHaveBeenCalledOnce();
    const [url, options] = request.mock.calls[0];
    expect(url).toBe('https://id.test/sessions/whoami');
    expect(options.headers.Cookie).toBe('akordi_session=abc=def');
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('asks on the internal network when that address is set', async () => {
    const request = answers(200, whoami);

    await readSession({
      cookie: 'akordi_session=abc',
      config: { ...config, authInternalUrl: 'http://kratos:4433/' },
      request,
    });

    expect(request.mock.calls[0][0]).toBe('http://kratos:4433/sessions/whoami');
  });

  it.each([undefined, '', 'consent=yes', 'other_akordi_session=abc', 'akordi_session='])(
    'is signed out without asking when the cookie header is %j',
    async (cookie) => {
      const request = answers(200, whoami);

      expect(await readSession({ cookie, config, request })).toBeNull();
      expect(request).not.toHaveBeenCalled();
    }
  );

  it.each([401, 403])('is signed out when Kratos answers %i', async (status) => {
    expect(
      await readSession({ cookie: 'akordi_session=abc', config, request: answers(status) })
    ).toBeNull();
  });

  it.each([500, 502, 404])('is not known when Kratos answers %i', async (status) => {
    expect(
      await readSession({ cookie: 'akordi_session=abc', config, request: answers(status) })
    ).toBeUndefined();
  });

  it('is not known when Kratos cannot be reached or is too slow', async () => {
    const request = vi.fn().mockRejectedValue(new Error('timeout'));

    expect(await readSession({ cookie: 'akordi_session=abc', config, request })).toBeUndefined();
  });

  it.each([
    ['the cookie name is not configured', { sessionCookieName: '' }],
    ['signing in is switched off', { authEnabled: false }],
    ['there is no address of Kratos', { authUrl: '' }],
  ])('is not known, and does not ask, when %s', async (_, override) => {
    const request = answers(200, whoami);

    expect(
      await readSession({
        cookie: 'akordi_session=abc',
        config: { ...config, ...override },
        request,
      })
    ).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });
});
