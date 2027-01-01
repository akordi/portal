/* eslint-disable no-console -- for debugging */
/* eslint-disable no-restricted-imports -- vite doesn`t use aliases in imports */
/* eslint-disable import/no-extraneous-dependencies -- vite mostly should use dev dependencies */
import { lxVitePortalVersionPlugin } from '@akordi/lx-ui/vite';
import vue from '@vitejs/plugin-vue';
import dns from 'dns';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import { createHtmlPlugin } from 'vite-plugin-html';
import mkcert from 'vite-plugin-mkcert';
import packageJson from './package.json';
import htmlLang from './src/utils/htmlLang.js';

// set ip4 as default dns lookup in order to support localhost
// https://vitejs.dev/config/server-options.html#server-host
dns.setDefaultResultOrder('ipv4first');

const CONFIG = {
  appName: 'Akordi.lv',
  appTitle: 'Dziesmu vārdu, akordu un tabu krātuve',
  appDescription:
    'Meklējiet akordus un dziesmu vārdus latviešu dziesmām un atrodiet tūkstošiem populāru dziesmu datubāzē.',
};

// package.json's version never changes between deploys, so every build gets its
// own id. lxVitePortalVersionPlugin writes CUSTOM_VERSION (read from the env)
// into version.json, index.html's window.config.version gets the same value,
// and lx-ui's version check compares the two. A CUSTOM_VERSION set by the
// caller wins.
function buildVersion() {
  process.env.CUSTOM_VERSION ||= `${packageJson.version}+${Date.now()}`;
  return process.env.CUSTOM_VERSION;
}

/**
 * @param { ReturnType<getEnvVariables> } env
 * @returns { import('vite').ServerOptions }
 */
const devServerSettings = (env) => {
  const url = new URL(env.BASE_URL);
  return {
    host: 'localhost', // Bind to localhost (127.0.0.1) for better compatibility
    port: url.port || 5173,
    https: url.protocol === 'https:',
    allowedHosts: ['localhost', 'www.akordi.localhost'],
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/sitemap.xml': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        rewrite: () => '/api/v2/sitemap.xml',
      },
    },
  };
};

const getEnvVariables = (mode, serving) => {
  // Load env file based on `mode` in the current working directory.
  // Set the third parameter to '' to load all env regardless of the `VITE_` prefix.
  const env = loadEnv(mode, process.cwd(), '');
  const envVariables = {
    VUE_APP_VERSION: `${packageJson.version}`,
    VUE_APP_ENVIRONMENT: serving ? 'local' : env.NODE_ENV,
    VUE_APP_NAME: CONFIG.appName,
    VUE_APP_TITLE: CONFIG.appTitle,
    VUE_APP_DESCRIPTION: CONFIG.appDescription,
    VUE_APP_AUTH_URL: env.AUTH_URL,
    VUE_APP_AUTH_ENABLED: env.AUTH_ENABLED,
    VUE_APP_SERVICE_URL: env.SERVICE_URL,
    VUE_APP_GTAG_ENABLED: env.GTAG_ENABLED,
    VUE_APP_GTAG_ID: env.GTAG_ID,
    VUE_APP_DEFAULT_LANGUAGE: env.DEFAULT_LANGUAGE,
    VUE_APP_LYRICS_AUTO_FIT_ENABLED: env.LYRICS_AUTO_FIT_ENABLED || 'true',
    VUE_APP_PLAY_ALONG_LYRICS_ENABLED: env.PLAY_ALONG_LYRICS_ENABLED || 'true',
    VUE_APP_MCP_ENABLED: env.MCP_ENABLED || 'false',
    HTML_LANG: htmlLang(env.DEFAULT_LANGUAGE),
    BASE_PATH: env.BASE_PATH,
    BASE_URL: env.PUBLIC_URL,
    // dev only
    VUE_APP_SERVICE_URL_PROXY: '',
    MOCK_SERVICE: false,
    VUE_APP_AUTH_URL_PROXY: '',
    MOCK_AUTH: false,
  };
  if (serving) {
    envVariables.BASE_URL = env.PUBLIC_URL;
    envVariables.BASE_PATH = envVariables.BASE_PATH || '/';
    envVariables.VUE_APP_VERSION += '-serve';
    envVariables.VUE_APP_SERVICE_URL = '/api/';
    envVariables.VUE_APP_SERVICE_URL_PROXY = env.SERVICE_URL;
    envVariables.VUE_APP_AUTH_URL_PROXY = env.AUTH_URL;
    envVariables.VUE_APP_GTAG_ENABLED = false;
    envVariables.VUE_APP_DEFAULT_LANGUAGE = env.DEFAULT_LANGUAGE || 'lv';
  } else {
    envVariables.VUE_APP_VERSION = buildVersion();
    envVariables.VUE_APP_ENVIRONMENT = '{{ENVIRONMENT}}';
    envVariables.VUE_APP_SERVICE_URL = '{{SERVICE_URL}}';
    envVariables.VUE_APP_AUTH_URL = '{{AUTH_URL}}';
    envVariables.VUE_APP_GTAG_ENABLED = '{{GTAG_ENABLED}}';
    envVariables.VUE_APP_GTAG_ID = '{{GTAG_ID}}';
    // Vite's `base` bakes into every built JS/CSS chunk's asset URLs, so it
    // needs a real value at build time (unlike the {{...}} tokens below,
    // index.html-only, substituted at request time by server.mjs). No real
    // deployment overrides it (portal-api's own BASE_PATH is unrelated).
    envVariables.BASE_PATH = envVariables.BASE_PATH || '/';
    envVariables.BASE_URL = '{{PUBLIC_URL}}';
    envVariables.VUE_APP_DEFAULT_LANGUAGE = '{{DEFAULT_LANGUAGE}}';
    envVariables.HTML_LANG = '{{HTML_LANG}}';
    envVariables.VUE_APP_NAME = '{{APP_NAME}}';
    envVariables.VUE_APP_TITLE = '{{APP_TITLE}}';
    envVariables.VUE_APP_DESCRIPTION = '{{APP_DESCRIPTION}}';
    envVariables.VUE_APP_AUTH_ENABLED = '{{AUTH_ENABLED}}';
    envVariables.VUE_APP_LYRICS_AUTO_FIT_ENABLED = '{{LYRICS_AUTO_FIT_ENABLED}}';
    envVariables.VUE_APP_PLAY_ALONG_LYRICS_ENABLED = '{{PLAY_ALONG_LYRICS_ENABLED}}';
    envVariables.VUE_APP_MCP_ENABLED = '{{MCP_ENABLED}}';
  }
  return envVariables;
};

/**
 * @returns { import('vite').UserConfigExport }
 * @description https://vitejs.dev/config/
 */
export default defineConfig((command) => {
  const serving = command?.command === 'serve' && command?.mode === 'development';
  const envVariables = getEnvVariables(command.mode, serving);
  // `vite build --ssr src/entry-server.js` (see package.json's build:server
  // script) sets isSsrBuild — split output so the client bundle (served as
  // static files) and the server bundle (run by server.mjs under Node) don't
  // overwrite each other.
  const outDir = command?.isSsrBuild ? './dist/server' : './dist/client';
  return {
    base: envVariables.BASE_PATH,
    resolve: {
      alias: [
        { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
        {
          find: '/lx-fonts',
          replacement: fileURLToPath(
            new URL('./node_modules/@akordi/lx-ui/dist/lx-fonts', import.meta.url)
          ),
        },
      ],
    },
    plugins: [
      vue(),
      createHtmlPlugin({
        minify: true,
        inject: {
          data: envVariables,
        },
      }),
      // Client build only: the SSR bundle has no index.html to compare against.
      !command?.isSsrBuild && lxVitePortalVersionPlugin(),
      serving &&
        mkcert({
          hosts: [
            'localhost',
            'www.akordi.localhost',
            'akordi.localhost',
            'id.akordi.localhost',
            'admin.akordi.localhost',
          ],
        }),
    ],
    build: {
      // https://vitejs.dev/config/#build-target
      target: ['es2020'],
      outDir,
      sourcemap: false,
      // Lets server.mjs link the CSS of the lazy route chunks a render used.
      ssrManifest: !command?.isSsrBuild,
      rollupOptions: {
        output: {
          // Rolldown (Vite 8+) accepts only a function for manualChunks, not an object map.
          manualChunks(id) {
            const n = id.replace(/\\/g, '/');
            if (n.includes('/node_modules/abcjs/')) return 'abcjs';
            if (
              n.includes('@tombatossals/chords-db/lib/guitar.json') ||
              n.includes('@tombatossals/chords-db/lib/ukulele.json')
            ) {
              return 'chords-db';
            }
            if (n.includes('/node_modules/chord-transposer/')) return 'chords';
          },
        },
      },
    },
    server: serving ? devServerSettings(envVariables) : {},
    test: {
      globals: true,
      setupFiles: [fileURLToPath(new URL('./tests/setup.js', import.meta.url))],
      environment: 'jsdom',
      isolate: false,
      include: ['tests/unit/**/*.js'],
    },
  };
});
