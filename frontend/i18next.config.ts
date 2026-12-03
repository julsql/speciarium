import { defineConfig } from 'i18next-cli';

/**
 * Contrôle des traductions :
 *  - `npm run i18n:check` : échoue si une clé utilisée manque dans fr/*.json
 *    ou si une clé des JSON n'est plus utilisée dans le code ;
 *  - `npm run i18n:lint` : signale les textes encore écrits en dur.
 */
export default defineConfig({
  locales: ['fr'],
  extract: {
    input: ['src/**/*.{ts,tsx}', '!src/**/*.test.{ts,tsx}', '!src/test/**'],
    output: 'src/i18n/{{language}}/{{namespace}}.json',
    defaultNS: 'common',
    nsSeparator: ':',
    keySeparator: '.',
    functions: ['t', 'i18n.t'],
    transComponents: ['Trans'],
    removeUnusedKeys: true,
    sort: false,
    indentation: 2,
    // Clés construites dynamiquement (`features.${key}.title`…) : conservées.
    preservePatterns: [
      'landing:features.*',
      'landing:howTo.steps.*',
      'layout:header.nav.*',
      'layout:pageTitle.*',
      'layout:sidebar.groupOptions.*',
      'especes:columns.*',
      'profil:themes.*',
      'profil:mapTiles.*',
    ],
  },
  // Les tests contiennent du texte de fixture : pas à traduire.
  lint: {
    ignore: ['src/**/*.test.{ts,tsx}', 'src/test/**'],
  },
});
