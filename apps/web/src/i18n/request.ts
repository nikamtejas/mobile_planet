import { getRequestConfig } from 'next-intl/server';
import { routing } from './routing';

/** Resolves the active locale per request and loads its message catalog. */
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locales = routing.locales as readonly string[];
  const locale = requested && locales.includes(requested) ? requested : routing.defaultLocale;

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
