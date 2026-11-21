import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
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

test("the manifest is on the V2 integration line", () => {
  // A MAJOR bump is deliberate; update this line check with it.
  assert.equal(manifest.version.split(".")[0], "2");
});

test("the development app defaults to signed staging Core locations", () => {
  const { nav_bar: navBar, ticket_sidebar: ticketSidebar } =
    manifest.location.support;

  assert.deepEqual(ticketSidebar, {
    url: "https://app.staging.askafter.io/connectors/zendesk/bootstrap",
    signed: true,
    flexible: true,
  });
  assert.deepEqual(navBar, {
    url: "https://app.staging.askafter.io/connectors/zendesk/admin/bootstrap",
    signed: true,
  });
  assert.equal(manifest.private, true);
  assert.equal(manifest.author.url, "https://app.staging.askafter.io");
});

async function packageFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(entries.filter((entry) => !entry.name.startsWith(".")).map((entry) => {
    const file = new URL(entry.name + (entry.isDirectory() ? "/" : ""), directory);
    return entry.isDirectory() ? packageFiles(file) : [file];
  }));
  return files.flat();
}

test("all AskAfter URLs in app package inputs use staging", async () => {
  const files = [
    manifestUrl,
    ...await packageFiles(new URL("../assets/", import.meta.url)),
    ...await packageFiles(new URL("../translations/", import.meta.url)),
  ];
  for (const file of files) {
    const content = await readFile(file, "utf8");
    for (const [url] of content.matchAll(/https?:\/\/(?:[a-z0-9-]+\.)*askafter\.io\b/gi)) {
      assert.equal(new URL(url).origin, "https://app.staging.askafter.io", file.pathname);
    }
  }
});
