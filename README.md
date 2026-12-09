# Torreo

Light and dark themes with no flash on load, and transitions between them.

- A tiny inline script picks the right theme before the first paint.
- A three-way choice: Auto (follow the system), Light and Dark.
- Only explicit choices are saved. Auto follows the system live, even while the page is open.
- Open tabs stay in sync.
- A ready-made toggle: three real buttons with pressed states for screen readers, styled with CSS custom properties.
- Switching pours the dark theme in from the button you pressed, and drains it out again. Or fades, or doesn't animate, or runs your own transition.
- Sets `color-scheme`, so scrollbars and form controls match.
- Zero dependencies, ESM, typed, and each part is its own export.

**Live demo:** [Introducing Torreo](https://prmgrammer.com/posts/torreo/) on prmgrammer.com, which uses it. Try the switch in the header.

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

Add the toggle where you want it, and register it in your client code:

```html
<torreo-toggle label="Color theme"></torreo-toggle>

<script type="module">
  import { defineToggle } from 'torreo/toggle';
  defineToggle();
</script>
```

That's all most sites need. `defineToggle()` creates the theme controller (with the pour transition), and every toggle on the page shares it. To configure the controller, create it yourself and pass it in:

```js
import { createTheme } from 'torreo/controller';
import { defineToggle } from 'torreo/toggle';

defineToggle({ theme: createTheme({ transition: 'fade' }) });
```

To build your own control instead, use the controller directly:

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
| `controller.animate(change, options?)` | Runs another change to the page, such as a palette, through the same transitions as a theme switch. See [Animating other changes](#animating-other-changes). |
| `controller.subscribe(fn)` | Calls `fn({ mode, effective })` after every change, including system changes in `auto` and changes from other tabs. Returns an unsubscribe function. |
| `controller.destroy()` | Removes all listeners and skips any running transition. The page keeps its current theme. |

### `torreo/toggle`

| Export | Description |
| --- | --- |
| `defineToggle({ theme?, name? })` | Registers the element (as `<torreo-toggle>` unless `name` is given) and sets the controller toggles use. Without `theme`, creates one with `createTheme()`. Returns the controller. Safe to call more than once. |
| `TorreoToggle` | The element class. Its `theme` property sets a controller for one toggle, overriding the shared one, and its `compact` property mirrors the `compact` attribute. |

| Attribute | Default | Description |
| --- | --- | --- |
| `label` | `'Theme'` | Accessible name of the button group. |
| `label-auto`, `label-light`, `label-dark` | `'Auto'`, `'Light'`, `'Dark'` | Button text. |
| `compact` | off | Show the buttons as icons, with their text kept for screen readers and as tooltips (see [Compact](#compact)). |

For icons, put content in the slots named `auto`, `light` and `dark`. Give icon-only content an accessible name, for example `<svg slot="dark" aria-label="Dark" role="img">`.

While a transition runs, the browser sends clicks on the page to `<html>`. The toggle still takes a click on a button that only changes the mode, such as Auto to Dark when the system is dark. A click that would change the theme waits until the transition ends.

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

## Styling the toggle

The toggle is a pill-shaped group of three buttons, each at least 44px tall. It inherits the font, and its defaults use the system colors, so it works unstyled in both themes. Set these custom properties on `torreo-toggle` (or any ancestor) to match your site:

| Property | Default | Use |
| --- | --- | --- |
| `--torreo-toggle-background` | `transparent` | Track |
| `--torreo-toggle-border-color` | `currentColor` at 30% | Track border |
| `--torreo-toggle-border-width` | `1px` | Track border |
| `--torreo-toggle-padding` | `3px` | Space between the track and the buttons |
| `--torreo-toggle-gap` | `0` | Space between buttons |
| `--torreo-toggle-radius` | `999px` | Track and button corners |
| `--torreo-toggle-height` | `44px` | Minimum button height and width |
| `--torreo-toggle-button-padding` | `0 1em` | Button padding |
| `--torreo-toggle-color` | `inherit` | Button text |
| `--torreo-toggle-font-weight` | `inherit` | Button text |
| `--torreo-toggle-selected-background` | `CanvasText` | Pressed button fill |
| `--torreo-toggle-selected-color` | `Canvas` | Pressed button text |
| `--torreo-toggle-selected-font-weight` | `inherit` | Pressed button text |
| `--torreo-toggle-focus-color` | `CanvasText` | Keyboard focus ring |
| `--torreo-toggle-focus-width` | `2px` | Keyboard focus ring |
| `--torreo-toggle-focus-offset` | `2px` | Keyboard focus ring |

```css
torreo-toggle {
  --torreo-toggle-background: var(--surface);
  --torreo-toggle-border-color: var(--rule);
  --torreo-toggle-selected-background: var(--brand);
  --torreo-toggle-selected-color: var(--bg);
  --torreo-toggle-focus-color: var(--brand);
}
```

For anything else, the parts are `group`, `button`, `auto`, `light`, `dark`, `icon` and `selected` (on the pressed button), for example `torreo-toggle::part(selected) { box-shadow: none; }`. In forced-colors mode the pressed button uses the system's selected colors.

The toggle renders once its script runs. Reserve its space so the header doesn't shift, with `torreo-toggle:not(:defined) { display: inline-block; width: 232px; height: 52px; }` sized to your labels. Without JavaScript the toggle stays empty and the page follows the system theme through your CSS fallback.

### Compact

Add the `compact` attribute (or set the `compact` property) to show each button as an icon: a half-filled circle for Auto, a sun for Light and a moon for Dark. The labels stay in the buttons for screen readers and show as tooltips, so the buttons keep their names. Compact buttons are 32px square by default.

```html
<torreo-toggle compact label="Color theme"></torreo-toggle>
```

| Property | Default | Styles |
| --- | --- | --- |
| `--torreo-toggle-compact-height` | `32px` | Compact button height and width |
| `--torreo-toggle-compact-button-padding` | `0` | Compact button padding |
| `--torreo-toggle-icon-size` | `1.2em` | Icon size |

A navigation that folds as space runs out can switch it for you: [Aditus](https://github.com/prmgrammer/aditus) sets `compact` on the toggle while its links are compact.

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
| `from`, `to` | The theme before and after. For `animate()`, both are the current theme. |
| `darker` | `true` when `to` is the darker theme. For `animate()`, the `darker` it was given. |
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

### Animating other changes

_Added in 0.2.0._

A page can restyle itself in ways other than light and dark: a second palette, an accent color, a high-contrast mode. `controller.animate(change, options?)` runs `change` inside a view transition, under the same rules as a theme switch: one transition at a time (a theme switch skips a running `animate()`, and the other way round), and an instant change when the API is missing or reduced motion is on.

| Option | Description |
| --- | --- |
| `trigger` | The element that was clicked, passed to the transition as `origin`. |
| `transition` | `'pour'`, `'fade'`, `'none'` or a function. Default: the controller's `transition`. |
| `darker` | Passed to the transition as `darker`, so the pour fills instead of draining. Default `false`. |

```js
let palette = 'coffee';

button.addEventListener('click', () => {
  palette = palette === 'coffee' ? 'mint' : 'coffee';
  // Apply the latest value, not one captured now: if another switch skips this
  // transition, the browser may run the change late.
  theme.animate(() => (document.documentElement.dataset.palette = palette), {
    trigger: button,
    darker: palette === 'coffee',
  });
});
```

An error thrown by `change` inside a transition is reported with `reportError()`, and the transition still finishes.

## How the no-flash snippet works

A theme set by a script that runs after the page loads arrives too late: the browser has already painted the default colors, and readers see a flash of the wrong theme.

The head snippet is an inline script of under 300 bytes, so it runs while `<head>` is parsed, before anything is drawn. It:

1. Reads the saved choice from localStorage, ignoring errors from blocked storage.
2. Falls back to `prefers-color-scheme` when nothing valid is saved.
3. Sets `data-theme` and `color-scheme` on `<html>`.

Because the snippet is generated from the same options as the controller, the two always agree on the storage key and attribute.

## License

[MIT](LICENSE)
