import { DEFAULT_ATTRIBUTE, DEFAULT_STORAGE_KEY, type BaseOptions } from './shared.js';

export type HeadOptions = BaseOptions;

/**
 * JSON-encode a value for use inside an inline `<script>`. Escaping `<` keeps a
 * value such as `</script>` from closing the tag early.
 */
function literal(value: string): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

/**
 * The no-flash script, as JavaScript source. Inline it in `<head>` before any
 * stylesheet so it runs before first paint. It reads the saved choice, falls back
 * to `prefers-color-scheme`, and sets the theme attribute and `color-scheme` on
 * `<html>`.
 *
 * Written pre-minified so the published string is exactly what ships.
 */
export function createHeadScript(options: HeadOptions = {}): string {
  const key = literal(options.storageKey ?? DEFAULT_STORAGE_KEY);
  const attribute = literal(options.attribute ?? DEFAULT_ATTRIBUTE);
  return (
    '(function(k,a){var d=document.documentElement,t;' +
    'try{t=localStorage.getItem(k)}catch(e){}' +
    'if(t!=="light"&&t!=="dark")' +
    't=window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";' +
    'd.setAttribute(a,t);d.style.colorScheme=t' +
    `})(${key},${attribute})`
  );
}

/** The no-flash script with the default options. */
export const headScript: string = createHeadScript();

export interface HeadTagOptions extends HeadOptions {
  /** CSP nonce to put on the `<script>` tag. */
  nonce?: string;
}

/** The no-flash script wrapped in a `<script>` tag, ready to put in `<head>`. */
export function headTag(options: HeadTagOptions = {}): string {
  const nonce = options.nonce ? ` nonce="${options.nonce.replace(/[^A-Za-z0-9+/=_-]/g, '')}"` : '';
  return `<script${nonce}>${createHeadScript(options)}</script>`;
}
