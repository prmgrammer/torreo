# Torreo

Light and dark themes with no flash on load, and transitions between them.

- A tiny inline script picks the right theme before the first paint.
- A three-way choice: Auto (follow the system), Light and Dark.
- Only explicit choices are saved. Auto follows the system live, even while the page is open.
- Open tabs stay in sync.
- Sets `color-scheme`, so scrollbars and form controls match.
- Zero dependencies, ESM, typed, and each part is its own export.

**Live demo:** [prmgrammer.com](https://prmgrammer.com) uses Torreo. Try the switch in the header.

> Torreo is in early development. The toggle element and the pour transition are on the way.

## Install

```sh
npm install torreo
```

## Usage

Put the head snippet in `<head>`, before your stylesheets:

```js
import { headTag } from 'torreo/head';

const html = `<head>${headTag()}<link rel="stylesheet" href="/site.css"></head>`;
```

In Astro:

```astro
---
import { headScript } from 'torreo/head';
---
<head>
  <script is:inline set:html={headScript} />
</head>
```

Then create the controller in your client code:

```js
import { createTheme } from 'torreo/controller';

const theme = createTheme();

theme.subscribe(({ mode, effective }) => {
  console.log(`mode: ${mode}, showing: ${effective}`);
});

theme.set('dark');
```

Style each theme with the attribute, and keep a `prefers-color-scheme` fallback for visitors without JavaScript:

```css
:root { --bg: #f7f2ec; --text: #2b1d14; }

@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) { --bg: #1c140f; --text: #f2e8dc; }
}

:root[data-theme='dark'] { --bg: #1c140f; --text: #f2e8dc; }
```

## API

### `torreo/controller`

| Export | Description |
| --- | --- |
| `createTheme(options?)` | Reads the saved choice, applies the theme to the root element and returns a controller. |
| `controller.mode` | `'auto'`, `'light'` or `'dark'`: what the reader picked. |
| `controller.effective` | `'light'` or `'dark'`: the theme on the page. |
| `controller.set(mode)` | Switches mode. `light` and `dark` are saved; `auto` clears the saved choice. State updates immediately. Throws a `TypeError` on an unknown mode. |
| `controller.subscribe(fn)` | Calls `fn({ mode, effective })` after every change, including system changes in `auto` and changes from other tabs. Returns an unsubscribe function. |
| `controller.destroy()` | Removes all listeners. The page keeps its current theme. |

### `torreo/head`

| Export | Description |
| --- | --- |
| `headScript` | The no-flash script as JavaScript source, with the default options. |
| `createHeadScript(options?)` | The same script for custom options. |
| `headTag(options?)` | The script wrapped in a `<script>` tag. Accepts a `nonce` for a Content Security Policy. |

### Options

The head snippet and the controller take the same options. Use the same values for both.

| Option | Default | Description |
| --- | --- | --- |
| `storageKey` | `'theme'` | localStorage key for the saved choice. |
| `attribute` | `'data-theme'` | Attribute set on `<html>` to `light` or `dark`. |
| `root` | `document.documentElement` | Controller only: the element that gets the attribute and `color-scheme`. |

Everything is also exported from `torreo`.

## How the no-flash snippet works

A theme set by a script that runs after the page loads arrives too late: the browser has already painted the default colours, and readers see a flash of the wrong theme.

The head snippet is an inline script of under 300 bytes, so it runs while `<head>` is parsed, before anything is drawn. It:

1. Reads the saved choice from localStorage, ignoring errors from blocked storage.
2. Falls back to `prefers-color-scheme` when nothing valid is saved.
3. Sets `data-theme` and `color-scheme` on `<html>`.

Because the snippet is generated from the same options as the controller, the two always agree on the storage key and attribute.

## License

[MIT](LICENSE)
