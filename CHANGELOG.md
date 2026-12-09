# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0] - 2026-12-08

### Added

- A compact `<torreo-toggle>`: the `compact` attribute (or property) shows each button as an icon, a half-filled circle for Auto, a sun for Light and a moon for Dark, with its label kept for screen readers and as a tooltip. Sized with `--torreo-toggle-compact-height`, `--torreo-toggle-compact-button-padding` and `--torreo-toggle-icon-size`, and the icons are exposed as the `icon` part.

## [0.2.1] - 2026-12-07

### Changed

- The README's live demo link goes to the post introducing Torreo.

### Fixed

- `<torreo-toggle>` takes clicks while a transition runs, when they only change the mode (Auto and Dark on a dark system, say). The browser sends clicks during a transition to `<html>`, so they used to be lost until it finished.

## [0.2.0] - 2026-12-07

### Added

- `controller.animate(change, options?)` runs another change to the page, such as a palette, through the same transitions and the same one-at-a-time rule as a theme switch.

## [0.1.0] - 2026-12-07

### Added

- `createTheme()` controller with `auto`, `light` and `dark` modes. Saves only explicit choices, follows the system theme live in `auto`, and syncs across tabs.
- No-flash head snippet: `headScript`, `createHeadScript()` and `headTag()`.
- Animated switches with the View Transitions API: `pour` (the default), `fade`, `none` or a custom function, through the `transition` option. `set()` takes the trigger element the pour starts from, and the `darker` option picks which theme pours in.
- Instant switches when the API is missing, reduced motion is on, the visible theme doesn't change, or the change comes from the system or another tab.
- Only one transition runs at a time; a new switch skips the running one.
- `<torreo-toggle>`: three buttons with `aria-pressed` in a labelled group, registered with `defineToggle()`. Labels come from attributes or slots, styling from CSS custom properties and parts. Every toggle on a page shares one controller.

[Unreleased]: https://github.com/prmgrammer/torreo/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/prmgrammer/torreo/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/prmgrammer/torreo/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/prmgrammer/torreo/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/prmgrammer/torreo/releases/tag/v0.1.0
