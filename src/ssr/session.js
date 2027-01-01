/**
 * Asks Kratos who the visitor is while the page is rendered on the server.
 *
 * The session cookie is out of reach of scripts in the browser, but it comes
 * with the page request, so the server can pass it on. The page then arrives
 * already signed in and the browser has nothing to ask.
 *
 * Works only when the cookie reaches this host: Kratos must set it for a
 * domain that covers the portal (session.cookie.domain). It is therefore off
 * until the portal is told the name of the cookie.
 *
 * @returns the answer of `sessions/whoami` for a signed-in visitor, `null` for
 *   a signed-out one, and `undefined` when it is not known (switched off,
 *   Kratos did not answer): the browser then asks, as it does without SSR.
 */
const TIMEOUT_MS = 1500;
// Kratos answers of "no such session".
const SIGNED_OUT = new Set([401, 403]);

function cookieValue(header, name) {
  const pair = (header || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair ? pair.slice(name.length + 1) : undefined;
}

export default async function readSession({ cookie, config, request = fetch }) {
  const { authEnabled, sessionCookieName: name, authInternalUrl, authUrl } = config;
  const kratos = authInternalUrl || authUrl;
  if (!authEnabled || !name || !kratos) {
    return undefined;
  }
  const value = cookieValue(cookie, name);
  if (!value) {
    return null;
  }
  const whoami = `${kratos.endsWith('/') ? kratos.slice(0, -1) : kratos}/sessions/whoami`;
  try {
    const response = await request(whoami, {
      // Only the session cookie: the visitor's other cookies are not Kratos's business.
      headers: { Accept: 'application/json', Cookie: `${name}=${value}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) {
      return await response.json();
    }
    return SIGNED_OUT.has(response.status) ? null : undefined;
  } catch (err) {
    // Kratos out of reach or too slow: not known, the browser will ask.
    return undefined;
  }
}
