import { defineRouting } from 'next-intl/routing';

/** Locale routing config — shared by middleware, navigation, and request config. */
export const routing = defineRouting({
  locales: ['en', 'mr'],
  defaultLocale: 'en',
  // Default locale has no prefix (/), Marathi is /mr/...
  localePrefix: 'as-needed',
});
