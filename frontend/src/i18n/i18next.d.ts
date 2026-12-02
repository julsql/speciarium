import 'i18next';
import type { defaultNS, resources } from './index';

// Clés de traduction typées : une clé inconnue est une erreur TypeScript.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: typeof defaultNS;
    resources: (typeof resources)['fr'];
  }
}
