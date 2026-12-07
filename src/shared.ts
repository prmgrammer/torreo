/** What the reader picked: follow the system, or force a theme. */
export type Mode = 'auto' | 'light' | 'dark';

/** The theme actually on the page. */
export type Theme = 'light' | 'dark';

/** Options shared by the head snippet and the controller. Use the same values for both. */
export interface BaseOptions {
  /** localStorage key for the saved choice. Default `"theme"`. */
  storageKey?: string;
  /** Attribute set on `<html>` to the effective theme. Default `"data-theme"`. */
  attribute?: string;
}

export const DEFAULT_STORAGE_KEY = 'theme';
export const DEFAULT_ATTRIBUTE = 'data-theme';
export const DARK_QUERY = '(prefers-color-scheme: dark)';

export const MODES: readonly Mode[] = ['auto', 'light', 'dark'];

export function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark';
}

export function isMode(value: unknown): value is Mode {
  return value === 'auto' || isTheme(value);
}
