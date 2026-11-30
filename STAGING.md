# Zendesk V2 staging

## Current development configuration

Since `2.2.0`, `manifest.json` is the public Marketplace app on the production
origin. Internal staging uses a generated private copy:

```sh
node scripts/staging-package.mjs   # writes tmp/staging (private: true, staging URLs)
zcli apps:validate tmp/staging
zcli apps:package tmp/staging
```

The existing, unpublished AskAfter private app and the current Zendesk account
are development resources. Update that same app in that same account with the
`tmp/staging` archive. Keep the app name `AskAfter` and its app/installation
IDs; a second account or app is not required. Staging Core keeps
`ZENDESK_APP_ID` = that private app's ID and leaves `ZENDESK_MARKETPLACE_*`
unset. There is no URL app setting or Zendesk-side credential store. The
previous `dist/` outputs are obsolete. Two independent Zendesk accounts cannot be
tested on staging (a private app installs only in its own account); that
acceptance runs on the Marketplace Preview app (Core
`docs/zendesk/MARKETPLACE-RELEASE.md`).

In the generated staging copy, the two signed manifest locations and author
website use `https://app.staging.askafter.io`. `assets/iframe.html` is an unused local context
demo; the actual sidebar and Settings UI are hosted by Core. Settings requests
use the iframe's own origin, so the staging hosted admin manages the staging
integration. Tenant and integration IDs are resolved by the existing broker;
do not supply IDs or tokens as app settings or copy old broker bindings/tokens.

All AskAfter paths below have the base **`https://app.staging.askafter.io`**:

| Purpose | Method / path |
| --- | --- |
| Signed sidebar entry | `POST /connectors/zendesk/bootstrap` |
| Signed Settings entry | `POST /connectors/zendesk/admin/bootstrap` |
| Hosted sidebar / Settings | `GET /connectors/zendesk`, `GET /connectors/zendesk/admin` |
| Settings read/provision / save | `POST` / `PUT /connectors/zendesk/api/settings` |
| Reconciliation report | `POST /connectors/zendesk/api/settings/reconciliation` |
| Other embedded APIs | `/connectors/zendesk/api/*` (same origin, broker authenticated) |
| AskAfter connect start / consent | `GET /connectors/zendesk/oauth/start`, `GET /oauth/authorize` |
| AskAfter connector callback | `GET /connectors/zendesk/oauth/callback` |
| Connector token / revoke APIs | `POST /api/oauth/token`, `POST /api/oauth/revoke` |
| Admin authority start / callback | `GET /connectors/zendesk/admin/authority/start`, `GET /connectors/zendesk/admin/authority/callback` |
| Runtime API start / callback | `GET /connectors/zendesk/admin/runtime-api/start`, `GET /connectors/zendesk/admin/runtime-api/callback` |
| Resolved-ticket webhook | `POST /api/integrations/zendesk/ticket-events` |
| Native comment webhook | `POST /api/integrations/zendesk/comment-events` |
| Disconnect / canonical feedback | `POST /connectors/zendesk/disconnect`, `GET /api/v1/feedback` |

The hosted broker exchanges/revokes AskAfter credentials through existing
server-side RPCs. Token APIs are not Zendesk app settings. Zendesk-issued OAuth
grants still use the current account's verified Zendesk host with
`GET /oauth/authorizations/new`, `POST /oauth/tokens` and
`DELETE /api/v2/oauth/tokens/current.json`; those are provider endpoints.

## Expected changes in the existing Zendesk account

This is the change plan to review before applying remote changes. No remote
change or deployment is performed by changing the repository.

| Resource | Expected transition |
| --- | --- |
| Existing private app | Update the package in place; preserve app and installation IDs. Both signed URLs become staging URLs. |
| Existing development admin-authority OAuth client | Set its redirect URI to `https://app.staging.askafter.io/connectors/zendesk/admin/authority/callback`; retain `users:read`. |
| Existing separate development runtime OAuth client | Set its redirect URI to `https://app.staging.askafter.io/connectors/zendesk/admin/runtime-api/callback`. Its Allowed scopes must permit `read` (ASK-146 history) and `webhooks:write` (V2 provisioning); Core requests exactly `read` or `read webhooks:write`. |
| `AskAfter — Event delivery` | Reuse its ID. Settings save refreshes bearer auth and repairs its endpoint to the staging ticket-events URL above. Subscription remains `conditional_ticket_events`. |
| `AskAfter — Reply event delivery` | Reuse its ID. Settings save refreshes bearer auth, repairs its endpoint to the staging comment-events URL above and sets its enabled state for the selected mode. Subscription remains `zen:event-type:ticket.comment_added`. |
| `AskAfter — Ticket solved`, `AskAfter — Ticket created`, `AskAfter — Ticket status changed` | Reuse matching IDs; reconciliation updates actions/conditions and active state to the staging Settings selection. Trigger actions reference the reused shared webhook ID. |
| Legacy `AskAfter — Public agent reply` trigger | Existing reconciliation disables it after the reply-webhook step succeeds; it is not deleted. |

Reconciliation matches exact webhook names and fixed trigger titles, not the
app ID. Inventory IDs, names, subscriptions and endpoints before the switch.
Do not rename these resources or manually create staging-prefixed copies.
If duplicate exact names or renamed legacy copies already exist, resolve their
ownership and trigger references before Save: reconciliation uses the first
exact match and does not deduplicate existing resources. Unrelated resources
are left alone. Missing required resources are created by the existing flow;
existing matching ones are updated, not duplicated.

### Core 0.49.0 rule automations (ASK-149..158)

The V2 Automations, Global exclusions, Test & verify and Version history views
are part of the existing Core-hosted `nav_bar` Settings page; their APIs are
same-origin `/connectors/zendesk/api/automations/*`. No new app location,
manifest setting, asset or second app is required.

- Connection → explicit reconnect requests `read webhooks:write` through the
  existing runtime client (`/connectors/zendesk/admin/runtime-api/start?provisioning=1`).
  Older read-only grants are never widened by refresh.
- Publishing an automation lets Core create/repair one managed native webhook,
  `AskAfter V2 <owner key>`, on the existing staging ticket-events URL with
  `ticket.created`, `ticket.comment_added`, `ticket.status_changed` and the
  needed user/organization custom-field subscriptions. Do not create it by hand.
- Provisioning runs only via `POST /api/internal/zendesk-automations/process`
  (every minute, `ASKAFTER_INTEGRATION_EVENTS_PROCESSING_SECRET`). Core 0.49.0
  does not schedule it; until it is scheduled, publication stays pending.
- Core 0.49.0 requires its 12 Zendesk migrations (`20261214090000`..`20261226090000`)
  on the staging database before the application is deployed.

Only the development OAuth clients/resources may change. Verify that they have
no unrelated production consumer. Do not alter AskAfter production runtime,
database, tenants or credentials. The app update itself needs no Core change;
Core 0.49.0 has its own release steps (see above).

## Verify existing Core staging configuration

Use the existing staging runtime/deployment process; do not overwrite its
private configuration with an example file or rotate stable encryption keys.

- `ASKAFTER_APP_URL` and `ASKAFTER_INTEGRATION_URL` must both explicitly equal
  `https://app.staging.askafter.io`. This keeps consent, webhook generation,
  callbacks and popup completion on staging despite any legacy URL fallback.
- `ASKAFTER_DEPLOYMENT_ENVIRONMENT=staging`; the deployed Core image/runtime
  must reference the independent staging database and its staging credentials.
- `ZENDESK_APP_ID` must equal the **existing development app's ID**. Updating
  that app does not require allocating another ID.
- Configure the existing development admin-authority client under
  `ZENDESK_ADMIN_AUTHORITY_GLOBAL_OAUTH_CLIENT_ID` and
  `ZENDESK_ADMIN_AUTHORITY_GLOBAL_OAUTH_CLIENT_SECRET`. Configure the separate
  runtime client under `ZENDESK_RUNTIME_API_OAUTH_CLIENT_ID` and
  `ZENDESK_RUNTIME_API_OAUTH_CLIENT_SECRET`. Do not merge these two clients or
  broaden their scopes.
- Keep `CONNECTOR_BROKER_TOKEN_ENCRYPTION_KEY`,
  `ZENDESK_ADMIN_AUTHORITY_TOKEN_ENCRYPTION_KEY` and
  `ZENDESK_RUNTIME_API_TOKEN_ENCRYPTION_KEY` stable and staging-only. No secret
  belongs in the app package. `ZENDESK_APP_SIGNING_SECRET` is obsolete.
- The `zendesk-connector` client in the staging database must allow exactly
  `https://app.staging.askafter.io/connectors/zendesk/oauth/callback`.
  The existing staging bootstrap already defines this. Verify the deployed
  state; do not run an unapproved bootstrap/migration or modify production.
- The staging platform Admin remains `https://admin.staging.askafter.io`;
  the embedded Zendesk Settings surface is on the Core host, not that Admin host.

RLS, broker identity/tenant checks and restore gate enforcement remain enabled.
The staging manifest alone cannot verify private runtime/database configuration.

## Manual transition and deployment

1. Inventory the existing private app, its app/installation IDs, the two
   development OAuth clients and AskAfter webhook/trigger IDs. Record only safe
   metadata. Use the expected-change table above; do not create another app.
2. Temporarily suspend both existing AskAfter development webhooks before
   changing their destinations. This prevents test events from reaching the old
   AskAfter environment during the transition. Do not change unrelated hooks.
3. Update the existing development OAuth callbacks as listed above and verify
   the staging Core configuration. No new OAuth client is needed when both
   current clients meet the existing scope/registration contract.
4. Validate/package the source directory locally, then manually upload the new
   package as an **update of the existing private app** in Zendesk Admin Center.
   Under **Apps and integrations → Apps → Zendesk Support apps → My Apps**,
   open the existing AskAfter app's menu and select **Update**, then its ZIP.
   Never upload the old root `AskAfter-Zendesk.zip` or an earlier `dist/` build.
   If using ZCLI to update, verify its configured app ID and current account
   first; do not invoke a create/new-installation workflow.
5. With the browser connected to staging VPN, reload the existing app, connect
   with a staging AskAfter login and select a staging test tenant. Complete
   fresh AskAfter consent and Zendesk authority/runtime grants as needed.
   Existing AskAfter-environment bindings do not transfer to staging.
6. Open Settings, select the staging Survey/configuration and Save. Existing
   Core/ZAF reconciliation performs the documented webhook/trigger updates.
   Verify webhook IDs have not changed, URLs use staging, trigger actions point
   at the intended existing webhook and no duplicate resources were created.
7. Reactivate the shared event-delivery webhook after a successful Save and
   destination check: reconciliation repairs its URL/authentication but does
   **not** reactivate an existing suspended shared webhook. The reply webhook's
   active state is reconciled from the selected feedback mode. Keep unused
   delivery paths disabled.
8. If Save reports that Core saved but Zendesk reconciliation failed, keep
   delivery suspended, correct the failure and retry Save. Do not create a new
   app/webhook as a workaround. Reconciliation is designed to be repeatable.

Source checks and packaging commands, from this repository:

```sh
node --test tests/*.test.mjs
node scripts/staging-package.mjs
zcli apps:validate tmp/staging
zcli apps:package tmp/staging
```

This manifest-only package has no compilation step. ZCLI validation/packaging
requires the installed Zendesk tooling and its configured authentication; use
the fresh archive path printed by ZCLI. Packaging does not install the app.
No automatic deploy is part of this task.

The native `.zcliignore` excludes old ZIPs, docs/tests and local configuration.
Inspect the fresh ZIP: its only app inputs should be `manifest.json`, `assets/`
and `translations/`. A failed ZCLI validation can still leave a ZIP in `tmp/`;
its existence alone does not mean Zendesk accepted or validated the package.

Official references: [updating an installed private app](https://support.zendesk.com/hc/en-us/articles/4409155972378-Managing-your-installed-apps)
and [ZCLI packaging/update commands](https://developer.zendesk.com/documentation/apps/getting-started/using-zcli/).

## Smoke test

Test signed sidebar/admin bootstrap and ZAF initialization, then AskAfter consent,
both Zendesk grant callbacks and Settings load/save. Browser AskAfter requests
must stay on `app.staging.askafter.io`; Settings must show the staging tenant's
Surveys and integration configuration. Test a synthetic resolved ticket and,
in a separate mode, a public staff reply. Verify staging connector logs and
feedback/survey results with controlled recipients; staging providers are real.
Repeat Save and confirm stable webhook/trigger IDs and resource counts.
Test disconnect/reconnect and non-admin denial of privileged Settings changes.

Browser pages, assets and OAuth callbacks remain VPN-only. The existing Caddy
exceptions expose only authenticated machine endpoints such as event delivery
and token/revoke. Do not expand public access. Test denial outside VPN separately.

## Source references, logging and release

The sibling Core repository supplies the existing behavior:
`docs/ZENDESK_CONNECTOR.md`, `docs/CONNECTOR_AUTHORIZATION.md`,
`src/app/connectors/zendesk/`, `src/lib/platform-urls/`,
`src/features/integrations/providers/zendesk/{automation-templates,reconciliation}.ts`,
and `deploy/staging/{runtime.env.example,provider-access.caddy,bootstrap.sql}`.

No backend mutation or logging implementation changes. Existing structured
broker, settings/reconciliation and event logs remain the diagnostic source;
never record secrets, OAuth values or raw customer/event payloads.
Version is `2.0.0`: the staging configuration of the V2 integration (Core-hosted
rule automations), maintained on `main`. It supersedes the unreleased `0.1.1`
staging package. Future production release uses an explicit reviewed edit of this
same manifest, its tests and matching provider/Core configuration; no parallel
production configuration is maintained now.

## Verification recorded on 2026-11-10

- 3 dependency-free Zendesk tests passed, including a scan of all package
  inputs for non-staging AskAfter URLs. Syntax and basic ESLint
  `no-unused-vars` / `no-undef` checks passed using Core's existing ESLint.
- The unchanged Core's relevant 103 Vitest files / 1566 tests passed, covering
  broker/Settings routes, provider reconciliation, OAuth and platform origins.
  Full Core typegen/typecheck/lint/build was not run; Core code is unchanged.
- ZCLI `2.4.0` was run temporarily through `npm exec`, without adding repository
  dependencies. Both `apps:validate` and `apps:package` reached an authorization
  failure because no Zendesk login was configured. Official validation and a
  successful full ZCLI package command remain blocked by authentication.
- The corrected packager produced `tmp/app-20261110204716528.zip` before that
  authentication failure. Its ZIP integrity, exact source manifest, allowed
  inputs and staging-only AskAfter URLs were independently checked. It contains
  no old ZIP, docs/tests or local configuration. Treat it as **not yet validated
  by Zendesk**, and complete official validation before deployment.
- Read-only staging probes returned bootstrap GET `405` and Settings GET `200`.
  No app upload, OAuth-client update, webhook/trigger mutation, Core deployment
  or database change was performed. Live IDs/credentials, deployed runtime
  configuration and end-to-end OAuth/Settings/event behavior need the manual
  checks above.

## Verification recorded on 2026-11-15 (Core 0.49.0)

- Core `961f5d1..bdf2dd0` changed no bootstrap route, ZAF usage, location or
  platform URL; V2 UI/APIs are Core-hosted on the same origin. The app source
  needed only the `0.1.1` version and this documentation.
- 3 manifest tests passed. ZCLI `2.4.0` with the development profile:
  `apps:validate .` → no validation errors; `apps:package .` →
  `tmp/app-20261114230431035.zip` (manifest, assets, translations only;
  staging-only AskAfter URLs). No app upload, OAuth-client, webhook or trigger
  change was performed.

## English/Hungarian app UI

The Core-hosted sidebar and administration UI resolve the current Zendesk user's
`currentUser.locale` through the existing ZAF client. Hungarian language variants
use Hungarian; other, missing, invalid or failed locale reads use English. The
package keeps `defaultLocale: "en"` and includes both `translations/en.json` and
`translations/hu.json`. These files supply app/installation metadata; they do not
translate the remote Core interface. See Core's `docs/zendesk/LOCALIZATION.md`.

Package the staging copy with `zcli apps:validate tmp/staging` and
`zcli apps:package tmp/staging`. Inspect the fresh archive for the exact staging manifest,
both translation files, and only manifest/assets/translations inputs. The old
root ZIP is not a release source. A ZIP emitted before an authentication failure
is locally inspectable but has not passed Zendesk validation. No upload or app
update is implied. Verify private Admin Center metadata with English and
Hungarian administrators in the authorized Zendesk test account before release.
