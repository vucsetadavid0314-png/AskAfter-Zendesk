import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const manifestUrl = new URL("../manifest.json", import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, "utf8"));

test("the manifest exposes a canonical AskAfter Zendesk SemVer", () => {
  assert.equal(manifest.name, "AskAfter");
  assert.match(
    manifest.version,
    /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/,
  );
  assert.notEqual(manifest.version, manifest.frameworkVersion);
});

test("the manifest retains the signed Core-hosted locations", () => {
  const { nav_bar: navBar, ticket_sidebar: ticketSidebar } =
    manifest.location.support;

  assert.deepEqual(ticketSidebar, {
    url: "https://askafter.io/connectors/zendesk/bootstrap",
    signed: true,
    flexible: true,
  });
  assert.deepEqual(navBar, {
    url: "https://askafter.io/connectors/zendesk/admin/bootstrap",
    signed: true,
  });
});
