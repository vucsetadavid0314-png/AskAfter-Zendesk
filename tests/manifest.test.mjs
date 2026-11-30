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

function allowedPackageUrl(file, value) {
  const url = new URL(value);
  return url.origin === "https://app.staging.askafter.io" ||
    (file.pathname.includes("/translations/") && url.href === "https://askafter.io/hu/adatkezeles");
}

test("runtime AskAfter URLs use staging; translation copy may link to the public privacy notice", async () => {
  const files = [
    manifestUrl,
    ...await packageFiles(new URL("../assets/", import.meta.url)),
    ...await packageFiles(new URL("../translations/", import.meta.url)),
  ];
  for (const file of files) {
    const content = await readFile(file, "utf8");
    for (const [url] of content.matchAll(/https?:\/\/(?:[a-z0-9-]+\.)*askafter\.io\b[^\s"'<>\\)]*/gi)) {
      assert.equal(allowedPackageUrl(file, url), true, file.pathname);
    }
  }
});

test("English is the default and both installation catalogs have the same required keys", async () => {
  assert.equal(manifest.defaultLocale, "en");
  const catalogs = await Promise.all(["en", "hu"].map(async (locale) =>
    JSON.parse(await readFile(new URL(`../translations/${locale}.json`, import.meta.url), "utf8"))));
  assert.deepEqual(Object.keys(catalogs[0].app).sort(), Object.keys(catalogs[1].app).sort());
  for (const { app } of catalogs) {
    assert.equal(app.name, "AskAfter");
    for (const key of ["name", "short_description", "long_description", "installation_instructions"]) {
      assert.equal(typeof app[key], "string");
      assert.ok(app[key].trim().length > 0);
    }
    assert.ok(app.short_description.length <= 80);
    assert.ok(app.long_description.length <= 3000);
    assert.ok(app.installation_instructions.length <= 3000);
  }
  assert.notEqual(catalogs[0].app.installation_instructions, catalogs[1].app.installation_instructions);
});

test("the public privacy exception cannot admit production runtime URLs", () => {
  const translation = new URL("../translations/en.json", import.meta.url);
  assert.equal(allowedPackageUrl(translation, "https://askafter.io/hu/adatkezeles"), true);
  for (const value of ["https://askafter.io/connectors/zendesk/bootstrap", "https://askafter.io/hu/adatkezeles?redirect=1", "https://app.askafter.io/connectors/zendesk/admin/bootstrap"]) {
    assert.equal(allowedPackageUrl(translation, value), false);
  }
  assert.equal(allowedPackageUrl(manifestUrl, "https://askafter.io/hu/adatkezeles"), false);
});
