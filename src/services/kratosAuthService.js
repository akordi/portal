import http from '@/services/http';

const serviceUrl = '/api/v2/';

export default () => {
  // No window when rendered on the server.
  const { publicUrl = '', authUrl = '' } = globalThis.window?.config ?? {};
  // The address of Kratos is configured with or without the closing slash.
  const auth = authUrl.endsWith('/') ? authUrl : `${authUrl}/`;
  const returnTo = (path = '') => encodeURIComponent(`${publicUrl}${path}`);

  return {
    authorize() {
      window.location.href = `${auth}self-service/login/browser?return_to=${returnTo('auth-done')}`;
    },

    session() {
      return http(auth).get('sessions/whoami');
    },

    extendSession() {
      return http(serviceUrl).post('/session/extend');
    },

    logout(routePath) {
      return http(auth).get(`self-service/logout/browser?return_to=${returnTo(routePath)}`);
    },
  };
};
