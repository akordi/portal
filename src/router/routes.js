import { LxBadge, LxList, LxValuePicker } from '@akordi/lx-ui';

const routes = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/layouts/MainLayout.vue'),
    meta: {
      title: 'pages.home.title',
      anonymous: false,
    },
    children: [
      {
        path: '',
        redirect: { name: 'dashboard' },
      },
      {
        path: '/login',
        name: 'login',
        meta: {
          title: 'pages.login.title',
          anonymous: true,
        },
        component: () => import('@/views/Login.vue'),
      },
      {
        path: '/signin',
        name: 'signin',
        meta: {
          title: 'pages.login.title',
          anonymous: true,
        },
        component: () => import('@/views/SignIn.vue'),
      },
      {
        path: '/signin-error',
        // Kratos was configured with this address before.
        alias: '/signInError',
        name: 'signinError',
        component: () => import('@/views/SignInError.vue'),
        meta: {
          title: ' ',
          anonymous: true,
        },
      },
      {
        path: '/dashboard',
        name: 'dashboard',
        meta: {
          title: 'pages.dashboard.title',
          anonymous: true,
          category: 'site',
          siteMapOrder: 1,
        },
        component: () => import('@/views/Dashboard.vue'),
      },
      {
        path: '/add',
        name: 'songNew',
        meta: {
          title: 'pages.songNew.title',
          anonymous: true,
          category: 'songs',
          siteMapOrder: 6,
        },
        component: () => import('@/views/SongNew.vue'),
      },
      {
        path: '/edit',
        name: 'songEdit',
        meta: {
          title: 'pages.songEdit.title',
          anonymous: true,
        },
        component: () => import('@/views/SongEdit.vue'),
      },
      {
        path: '/akordi/artists',
        name: 'akordiArtistList',
        meta: {
          title: 'pages.akordiArtistLetter.title',
          anonymous: true,
          hydrationPreload: [LxList],
          category: 'songs',
          siteMapOrder: 4,
        },
        component: () => import('@/views/ArtistList.vue'),
      },
      {
        path: '/find/:letter',
        name: 'akordiArtistLetter',
        meta: {
          title: 'pages.akordiArtistLetter.title',
          anonymous: true,
          hydrationPreload: [LxList],
        },
        component: () => import('@/views/ArtistList.vue'),
      },
      {
        path: '/band/:url',
        name: 'akordiArtistView',
        meta: {
          title: 'pages.akordiArtistLetter.title',
          anonymous: true,
          hydrationPreload: [LxList],
          breadcrumbs: [
            { text: 'pages.akordiArtistLetter.title', to: { name: 'akordiArtistList' } },
          ],
        },
        component: () => import('@/views/ArtistView.vue'),
      },
      {
        path: '/search',
        name: 'songSearch',
        meta: {
          title: 'pages.songSearch.title',
          description: 'pages.songSearch.description',
          anonymous: true,
          category: 'songs',
          siteMapOrder: 1,
        },
        component: () => import('@/views/SongSearch.vue'),
      },
      {
        path: '/search/song/:url',
        name: 'songSearchSongView',
        meta: {
          anonymous: true,
          breadcrumbs: [
            {
              text: 'pages.songSearch.title',
              to: { name: 'songSearch' },
              retainQueryParams: true,
            },
          ],
          songPage: true,
        },
        component: () => import('@/views/SongView.vue'),
      },
      {
        path: '/new',
        name: 'songListNew',
        meta: {
          title: 'pages.songListNew.title',
          description: 'pages.songListNew.description',
          anonymous: true,
          category: 'songs',
          siteMapOrder: 2,
          breadcrumbs: [{ text: 'pages.songSearch.title', to: { name: 'songSearch' } }],
        },
        component: () => import('@/views/SongListNew.vue'),
      },
      {
        path: '/new/song/:url',
        name: 'songListNewSongView',
        meta: {
          anonymous: true,
          breadcrumbs: [
            {
              text: 'pages.songListNew.title',
              to: { name: 'songListNew' },
            },
          ],
          songPage: true,
        },
        component: () => import('@/views/SongView.vue'),
      },
      {
        path: '/top',
        name: 'songListTop',
        meta: {
          title: 'pages.songListTop.title',
          description: 'pages.songListTop.description',
          anonymous: true,
          hydrationPreload: [LxList, LxValuePicker],
          category: 'songs',
          siteMapOrder: 3,
          breadcrumbs: [{ text: 'pages.songSearch.title', to: { name: 'songSearch' } }],
        },
        component: () => import('@/views/SongListTop.vue'),
      },
      {
        path: '/top/song/:url',
        name: 'songListTopSongView',
        meta: {
          anonymous: true,
          breadcrumbs: [
            {
              text: 'pages.songListTop.title',
              to: { name: 'songListTop' },
            },
          ],
          songPage: true,
        },
        component: () => import('@/views/SongView.vue'),
      },
      {
        path: '/song/:url',
        name: 'akordiSongView',
        meta: {
          anonymous: true,
          songPage: true,
        },
        component: () => import('@/views/SongView.vue'),
      },
      {
        path: '/chords',
        name: 'chordsLibrary',
        meta: {
          title: 'pages.chordsLibrary.title',
          description: 'pages.chordsLibrary.description',
          anonymous: true,
          category: 'chords',
          siteMapOrder: 1,
        },
        component: () => import('@/views/ChordsLibraryView.vue'),
      },
      {
        path: '/tags',
        name: 'tagList',
        meta: {
          title: 'pages.tagList.title',
          description: 'pages.tagList.description',
          anonymous: true,
          category: 'songs',
          siteMapOrder: 5,
        },
        component: () => import('@/views/TagList.vue'),
      },
      {
        path: '/tag/:url',
        name: 'tagView',
        meta: {
          title: 'pages.tagView.title',
          anonymous: true,
          hydrationPreload: [LxList, LxBadge],
          breadcrumbs: [{ text: 'pages.tagList.title', to: { name: 'tagList' } }],
        },
        component: () => import('@/views/TagView.vue'),
      },
      {
        path: '/user/profile',
        name: 'userProfile',
        meta: {
          title: 'pages.userProfile.title',
          anonymous: false,
          category: 'site',
          siteMapOrder: 3,
        },
        component: () => import('@/views/UserProfile.vue'),
      },
      {
        path: '/songbooks',
        name: 'songbook',
        meta: {
          title: 'pages.songbook.title',
          anonymous: false,
          category: 'site',
          siteMapOrder: 2,
        },
        component: () => import('@/views/Songbook.vue'),
      },
      {
        path: '/songbooks/:id',
        name: 'songbookView',
        meta: {
          anonymous: true,
          breadcrumbs: [{ text: 'pages.songbook.title', to: { name: 'songbook' } }],
        },
        component: () => import('@/views/SongbookView.vue'),
      },
      {
        path: '/songbooks/:id/add',
        name: 'songbookAddSongs',
        meta: {
          anonymous: false,
          breadcrumbs: [
            { text: 'pages.songbook.title', to: { name: 'songbook' } },
            { text: 'pages.songbook.edit', to: { name: 'songbookEdit' } },
          ],
        },
        component: () => import('@/views/SongbookAddSongs.vue'),
      },
      {
        path: '/songbooks/:id/edit',
        name: 'songbookEdit',
        meta: {
          anonymous: false,
          breadcrumbs: [{ text: 'pages.songbook.title', to: { name: 'songbook' } }],
        },
        component: () => import('@/views/SongbookEdit.vue'),
      },
      {
        path: '/songbooks/:id/song/:url',
        name: 'songbookViewSongView',
        meta: {
          anonymous: true,
          breadcrumbs: [
            {
              text: 'pages.songbook.title',
              to: { name: 'songbook' },
            },
          ],
          songPage: true,
        },
        component: () => import('@/views/SongView.vue'),
      },
      {
        // Locale-neutral slug — this same route tree is deployed to every
        // country site (lv/lt/ee/es), so it can't be a Latvian word like the
        // old /akordu-generators was.
        path: '/chordgen',
        name: 'chordGeneratorList',
        meta: {
          title: 'pages.chordGenerator.title',
          anonymous: true,
          category: 'chords',
          siteMapOrder: 2,
        },
        component: () => import('@/views/ChordGeneratorList.vue'),
      },
      {
        path: '/chordgen/new',
        name: 'chordGeneratorSubmit',
        meta: {
          title: 'pages.chordGenerator.submitTitle',
          anonymous: true,
          breadcrumbs: [{ text: 'pages.chordGenerator.title', to: { name: 'chordGeneratorList' } }],
        },
        component: () => import('@/views/ChordGeneratorSubmit.vue'),
      },
      {
        path: '/chordgen/:id',
        name: 'chordGeneratorView',
        meta: {
          anonymous: true,
          breadcrumbs: [{ text: 'pages.chordGenerator.title', to: { name: 'chordGeneratorList' } }],
        },
        component: () => import('@/views/ChordGeneratorView.vue'),
      },

      {
        path: '/error',
        name: 'error',
        component: () => import('@/views/Error404.vue'),
        meta: { title: ' ', anonymous: true },
      },
      {
        path: '/forbidden',
        name: 'forbidden',
        component: () => import('@/views/Error403.vue'),
        meta: { title: ' ', anonymous: true },
      },
      {
        path: '/not-authorized',
        name: 'notAuthorized',
        component: () => import('@/views/Error401.vue'),
        meta: { title: ' ', anonymous: true },
      },
      {
        path: '/accessibility-settings',
        name: 'accessibilitySettings',
        meta: {
          title: 'accessibilitySettings.title',
          description: 'accessibilitySettings.description',
          anonymous: true,
          category: 'site',
          siteMapOrder: 4,
        },
        component: () => import('@/views/AccessibilitySettings.vue'),
      },
      {
        path: '/sessionEnded',
        name: 'sessionEnded',
        component: () => import('@/views/SessionEnded.vue'),
        meta: { title: 'pages.sessionEnded.title', anonymous: true },
      },
      {
        path: '/:pathMatch(.*)*',
        name: 'notFound',
        alias: '/notFound',
        meta: { title: 'pages.notFound.title', anonymous: true },
        component: () => import('@/views/NotFound.vue'),
      },

      {
        path: '/auth-done',
        name: 'authDone',
        component: () => import('@/views/AuthDone.vue'),
        meta: { title: 'pages.auth.title', anonymous: true },
      },
    ],
  },
];

export default routes;
