# AskAfter Zendesk

This directory contains the private Zendesk app package definition for AskAfter.
Zendesk loads the ticket-sidebar and administration interfaces from signed,
Core-hosted locations declared in `manifest.json`.

The existing private development app defaults to **AskAfter staging** at
`https://app.staging.askafter.io`. Use the current Zendesk development account
and update the existing app; no second app, account, environment selector or
parallel production build is needed. See [STAGING.md](STAGING.md) for the exact
OAuth callbacks, existing webhook/trigger transition and manual smoke test.

## Application version

`manifest.json`'s `version` field is the single canonical source for the
AskAfter Zendesk product version. It uses `MAJOR.MINOR.PATCH` without a leading
`v` and evolves independently from AskAfter Core and AskAfter Jira.

The manifest's `frameworkVersion` is the Zendesk Apps Framework version. It is
platform metadata and must not be used as, or changed alongside, the AskAfter
Zendesk product version unless Zendesk itself requires that framework change.

The current version is `2.0.0`, the V2 integration (Core-hosted rule
automations). It is developed on `main`; there is no separate v2 branch. Its
MAJOR `2` is unrelated to `frameworkVersion` `2.0`.

To print the application identity directly from the canonical source:

```sh
node -p '"AskAfter Zendesk " + require("./manifest.json").version'
```

## Version policy

- PATCH: bug fixes and internal corrections without meaningful feature growth.
- MINOR: new backward-compatible product functionality.
- MAJOR: intentionally breaking public or integration contracts. A MAJOR bump
  also updates the version-line check in `tests/manifest.test.mjs`.
- The earlier 0.x releases bumped MINOR for features and breaking architectural
  changes; that rule no longer applies from 2.0.0.

To bump the app, edit only `manifest.json`'s `version` field, then run the
validation commands below. Do not add a second version file or copy the version
into hosted UI source. Release tags may later use `zendesk-vMAJOR.MINOR.PATCH`,
but tagging is not part of the normal version edit.

## Validation

The local dependency-free contract test validates the canonical version format
and its current MAJOR line (2.x), keeps it distinct from the Zendesk framework version, and protects the required
signed Core-hosted locations:

```sh
node --test tests/manifest.test.mjs
```

The tests also reject non-staging AskAfter URLs in the manifest, assets and
translations. There is no compilation step, package manager dependency or
separate build script in this manifest-only repository.

When Zendesk ZCLI is installed and authenticated, validate the app manifest with:

```sh
zcli apps:validate .
```

## Hosted UI and build identification

The Core-hosted URLs in `manifest.json` do not receive the package version or a
build identifier through a repository-defined parameter. This package has no
build pipeline or runtime bridge that can inject those values without creating
a second source of truth, so the hosted UI does not display the Zendesk package
version. Inspect `manifest.json` for the release version.

This directory also has no Git or CI metadata from which to derive a build SHA.
If a release pipeline later supplies a commit identifier, record it as separate
build metadata; never use it in place of the SemVer product version. There is no
Zendesk-side startup logger in this manifest-only package.

## Packaging and release

Package directly from this directory: `manifest.json` is the single staging
configuration. The previous `dist/staging` / `dist/production` outputs and
environment build script have been removed; do not use old generated copies.
`.zcliignore` excludes old ZIPs, documentation/tests and local configuration
from the archive produced by the existing ZCLI packager.

`AskAfter-Zendesk.zip` is an existing generated archive that predates the
current source version. It is stale, is not a version source, and must not be
uploaded. Do not edit it by hand.

Packaging is a release action. After validation, create a fresh archive with
Zendesk ZCLI from this directory:

```sh
zcli apps:package .
```

Review the generated archive, then manually **update the existing private
development app** in the current Zendesk account. Preserve its app ID; do not
upload a second app or use the stale archive. Packaging does not deploy.

Do not run the packaging command merely to validate a source change. Review the
new archive and upload it through the intended Zendesk release workflow only
when a release is authorized.

## Future production release

A later production release can change this same manifest's hosted URLs and
author website to the approved production integration origin, adjust the URL
contract tests, and configure the corresponding Core deployment and provider
callbacks. No runtime environment switch or second configuration is needed
until there is an actual production release requirement. The current checkout
and every package built from it target staging only.
