# Torreo

Light and dark themes with no flash on load, and transitions between them.

- A tiny inline script picks the right theme before the first paint.
- A three-way choice: Auto (follow the system), Light and Dark.
- Only explicit choices are saved. Auto follows the system live, even while the page is open.
- Open tabs stay in sync.
- Switching pours the dark theme in from the button you pressed, and drains it out again. Or fades, or doesn't animate, or runs your own transition.
- Sets `color-scheme`, so scrollbars and form controls match.
- Zero dependencies, ESM, typed, and each part is its own export.

**Live demo:** [prmgrammer.com](https://prmgrammer.com) uses Torreo. Try the switch in the header.

> Torreo is in early development. The toggle element is on the way.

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

button.addEventListener('click', () => theme.set('dark', button));
```

Pass the clicked element to `set()` so the pour starts from it.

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
| `controller.set(mode, trigger?)` | Switches mode. `light` and `dark` are saved; `auto` clears the saved choice. State updates immediately and the page follows through the transition. `trigger` is the element the pour starts from. Throws a `TypeError` on an unknown mode. |
| `controller.subscribe(fn)` | Calls `fn({ mode, effective })` after every change, including system changes in `auto` and changes from other tabs. Returns an unsubscribe function. |
| `controller.destroy()` | Removes all listeners and skips any running transition. The page keeps its current theme. |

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
| `transition` | `'pour'` | Controller only: `'pour'`, `'fade'`, `'none'` or a function (see below). |
| `darker` | `'dark'` | Controller only: the theme the pour fills with. Switching to the other one drains. |

Everything is also exported from `torreo`.

## Transitions

Switches made with `set()` animate with the [View Transitions API](https://developer.mozilla.org/docs/Web/API/View_Transition_API). The theme changes instantly instead when:

- the browser doesn't support View Transitions,
- the reader has reduced motion turned on,
- the switch doesn't change the theme on the page (for example Dark to Auto on a dark system), or
- the change comes from the system theme or another tab.

| Transition | Behaviour |
| --- | --- |
| `pour` | To the darker theme, a thin stream falls from the trigger and the new theme rises from the bottom behind a wavy surface (1.2 s). To the lighter theme, the old theme drains out through the bottom (0.95 s). |
| `fade` | A 300 ms cross-fade. |
| `none` | No animation. |

Only one transition runs at a time. A new switch skips the running one before it starts, each transition cleans up only what it added (its styles and animations, before the browser removes the snapshots), and the controller's state is always the latest choice, so clicking quickly never leaves the page between themes.

### Custom transitions

A transition is a function. Torreo calls it right after the view transition starts, with a context:

| Field | Description |
| --- | --- |
| `from`, `to` | The theme before and after. |
| `darker` | `true` when `to` is the darker theme. |
| `origin` | `{ x, y }`, the centre of the trigger in viewport pixels, or `null`. |
| `ready` | Resolves when the snapshots can be animated. Never rejects; never settles if the transition ends or is skipped first. |
| `signal` | An `AbortSignal` aborted when the transition finishes or is skipped, before the snapshots are removed. Cancel your animations when it fires. |
| `viewTransition` | The underlying `ViewTransition`. |
| `addStyles(css)` | Adds CSS for this transition only. Torreo removes it when the transition ends or is skipped. |

```js
import { createTheme } from 'torreo';

const theme = createTheme({
  transition({ origin, ready, signal, addStyles }) {
    addStyles('::view-transition-old(root),::view-transition-new(root){animation:none}');
    const x = origin?.x ?? innerWidth / 2;
    const y = origin?.y ?? innerHeight / 2;
    ready.then(() => {
      const animation = document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(150vmax at ${x}px ${y}px)`] },
        { duration: 500, easing: 'ease-in', fill: 'both', pseudoElement: '::view-transition-new(root)' },
      );
      signal.addEventListener('abort', () => animation.cancel());
    });
  },
});
```

The built-in `pour` and `fade` are exported too, so a custom transition can hand off to one of them.

## How the no-flash snippet works

A theme set by a script that runs after the page loads arrives too late: the browser has already painted the default colours, and readers see a flash of the wrong theme.

The head snippet is an inline script of under 300 bytes, so it runs while `<head>` is parsed, before anything is drawn. It:

1. Reads the saved choice from localStorage, ignoring errors from blocked storage.
2. Falls back to `prefers-color-scheme` when nothing valid is saved.
3. Sets `data-theme` and `color-scheme` on `<html>`.

Because the snippet is generated from the same options as the controller, the two always agree on the storage key and attribute.

## License

[MIT](LICENSE)
