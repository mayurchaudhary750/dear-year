import { z } from 'zod';
import {
  isValidLocalDate,
  MAX_TRACKING_YEAR,
  MIN_TRACKING_YEAR,
  SUPPORTED_CURRENCIES,
} from '@life-tracker/shared-types';

export const localDateSchema = z
  .string()
  .refine((val) => isValidLocalDate(val), { message: 'Must be a valid YYYY-MM-DD calendar date.' });

export const trackingYearSchema = z
  .number()
  .int()
  .min(MIN_TRACKING_YEAR)
  .max(MAX_TRACKING_YEAR);

export const ianaTimezoneSchema = z.string().min(1).max(64).refine(
  (tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Must be a valid IANA timezone identifier.' },
);

export const currencySchema = z
  .string()
  .length(3)
  .transform((s) => s.toUpperCase())
  .refine((code) => SUPPORTED_CURRENCIES.includes(code), {
    message: 'Unsupported ISO-4217 currency code.',
  });

export const optionalModuleKeySchema = z.enum([
  'habits',
  'goals',
  'journal',
  'mood',
  'fitness',
  'finance',
  'learning',
  'countdowns',
  'wrapped',
  'sharing',
]);
