# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

- `npm ci` installs the dependencies. `.nvmrc` names the Node version.
- `npm run dev` starts the dev server.
- `npm run build -- --site=https://vinado.de` builds the site into `dist/`. Without `--site`, the sitemap is skipped and the PGP page shows no valid URL.
- `npm run test:e2e` builds the Docker image and runs Playwright against it. Docker must be running.
- `npm run test:e2e -- tests/pages.spec.ts -g "cv shows all sections"` runs a single test.
- `npm run check:overrides` finds obsolete npm overrides.

There is no linter and there are no unit tests.

## Architecture

This is a static Astro site. The `Dockerfile` builds it with Node and copies only `dist/` into an nginx image. The nginx configuration, including the Content Security Policy, is written inline in the `Dockerfile`.

- The CSP allows scripts only from the site itself. Inline scripts are blocked, so client code lives in `public/` as separate files. `npm run dev` does not send the CSP. Only the E2E tests catch violations.
- `src/pages/index.astro` and `src/pages/pgp-keys.astro` use `src/layouts/Main.astro`. `src/pages/cv.astro` is German and has its own HTML document, so changes to the layout or `<head>` need a second edit there.
- `src/styles/tw.css` imports the Tailwind theme and utilities without Preflight. `src/styles/base.css` replaces it and defines the colors, including dark mode.
- Tailwind scans the whole repository for class names. Exclude new text files outside `src/` with `@source not` in `tw.css`, or their words end up as CSS classes.
- Font Awesome is vendored in `public/fontawesome/` and replaces `<i>` elements with SVGs in the browser.

## End-to-end tests

Every test fails on console errors, failed requests and responses with status 400 or higher (`e2e/tests/fixtures.ts`). Import `test` from there, not from `@playwright/test`. Screenshot tests run only in CI. `e2e/README.md` describes how to update the reference images.

## Releases

Every push to `main` publishes a Docker image and tags a release, unless it only touches the `paths-ignore` list in `.github/workflows/deploy.yml`. Merged pull requests release a patch version by default. The labels `release:minor` and `release:major` raise the other parts. The version in `package.json` is not used.

`trivy.yml` scans the published image daily. If it finds fixable vulnerabilities, it rebuilds the latest release and fails on purpose.

## npm overrides

Use `overrides` in `package.json` only to replace vulnerable transitive dependencies that upstream has not updated yet. Remove them once upstream has caught up.

`overrides.yml` runs `npm run check:overrides` every Monday and fails as long as an obsolete override remains. The check resolves the newest dependency tree without any overrides and runs `npm audit` on it. An override is obsolete if the audit does not report its package. New overrides are covered automatically.

To add an override:

1. Add it to `package.json` and run `npm install`.
2. Run `npm audit`, `npm run check:overrides` and `npm run test:e2e`.
3. Name the advisory and the blocking upstream package in the commit message.

To remove an obsolete override:

1. Delete it from `package.json` and run `npm update`.
2. Run the same three checks.

The check has two limits. It reports overrides that exist for reasons other than an advisory as obsolete. It also keeps an override while its package depends on another vulnerable package, even if the override itself no longer changes anything.
