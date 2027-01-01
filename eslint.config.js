import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';

/**
 * Ce que le linter apporte EN PLUS de `tsc --noEmit`, déjà exécuté en CI :
 * TypeScript valide les types, pas l'usage des hooks. Un tableau de dépendances
 * faux compile parfaitement — et un mémo qui ne s'invalide pas ressert une
 * valeur périmée sans que rien ne le signale. C'est précisément le risque du
 * cache de séries de l'accueil (cf. lib/habitMemo).
 *
 * ── Pourquoi PAS le préréglage complet de `eslint-plugin-react-hooks` ──
 * Sa version 7 embarque les règles issues du React Compiler (`refs`, `purity`,
 * `set-state-in-effect`, `preserve-manual-memoization`…). Passées sur ce dépôt,
 * elles relèvent 21 erreurs qui sont presque toutes des choix DÉLIBÉRÉS et
 * documentés : le cache de séries porté par un ref, l'ordre local du
 * glisser-déposer, la clé du coffre gardée hors du rendu. Les adopter voudrait
 * dire réécrire ces mécanismes pour satisfaire le modèle du compilateur — un
 * choix d'architecture, pas un réglage d'outil. On garde donc les deux règles
 * classiques, celles qui attrapent de vrais bugs sans imposer de modèle.
 */
export default tseslint.config(
  {
    ignores: ['dist', 'dist-windows', 'src-tauri', 'node_modules', 'coverage', 'playwright-report', 'test-results', '.claude'],
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    languageOptions: { ecmaVersion: 2022, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      // Un composant exporté aux côtés d'autres valeurs casse le rechargement à
      // chaud ; avertissement seulement, ça ne doit pas bloquer la CI.
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // `_` en préfixe = inutilisé à dessein (paramètre qui ne porte qu'une
      // signature, champ écarté par déstructuration).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    // Fichiers de configuration : Node, et la référence triple-slash est la
    // façon dont Vitest documente l'ajout de ses types à la config Vite.
    files: ['*.config.ts', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
    rules: { '@typescript-eslint/triple-slash-reference': 'off' },
  },
  {
    // Tests : jsdom fournit les globales du navigateur, Playwright celles de Node.
    files: ['**/*.test.{ts,tsx}', 'e2e/**/*.ts'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
);
