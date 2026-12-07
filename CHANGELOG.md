# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- `createTheme()` controller with `auto`, `light` and `dark` modes. Saves only explicit choices, follows the system theme live in `auto`, and syncs across tabs.
- No-flash head snippet: `headScript`, `createHeadScript()` and `headTag()`.
