import assert from "node:assert/strict";
import { access, readFile, readdir } from "node:fs/promises";
import { inflateSync } from "node:zlib";
import test from "node:test";

const manifestUrl = new URL("../manifest.json", import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, "utf8"));
const PRODUCTION_ORIGIN = "https://askafter.io";
const PRIVACY_NOTICE = "https://askafter.io/hu/adatkezeles";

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

test("the public Marketplace app uses the signed production Core locations", () => {
  const { nav_bar: navBar, ticket_sidebar: ticketSidebar } =
    manifest.location.support;

  assert.deepEqual(Object.keys(manifest.location), ["support"]);
  assert.deepEqual(Object.keys(manifest.location.support).sort(), ["nav_bar", "ticket_sidebar"]);
  assert.deepEqual(ticketSidebar, {
    url: `${PRODUCTION_ORIGIN}/connectors/zendesk/bootstrap`,
    signed: true,
    flexible: true,
  });
  assert.deepEqual(navBar, {
    url: `${PRODUCTION_ORIGIN}/connectors/zendesk/admin/bootstrap`,
    signed: true,
  });
  assert.equal(manifest.private, false);
  assert.deepEqual(manifest.author, { name: "AskAfter", email: "support@askafter.io", url: PRODUCTION_ORIGIN });
  assert.equal(manifest.defaultLocale, "en");
  assert.equal(manifest.frameworkVersion, "2.0");
  for (const key of ["parameters", "oauth", "domainWhitelist", "signedUrls", "marketingOnly"])
    assert.equal(Object.hasOwn(manifest, key), false, `${key} is not used: OAuth and settings stay in Core`);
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
  if (file.pathname.includes("/translations/")) return url.href === PRIVACY_NOTICE;
  return url.origin === PRODUCTION_ORIGIN && (url.pathname === "/" || url.pathname.startsWith("/connectors/zendesk/"));
}

test("package inputs reference only production Core locations and the public privacy notice", async () => {
  const files = [
    manifestUrl,
    ...(await packageFiles(new URL("../assets/", import.meta.url))).filter((file) => file.pathname.endsWith(".svg")),
    ...await packageFiles(new URL("../translations/", import.meta.url)),
  ];
  for (const file of files) {
    const content = await readFile(file, "utf8");
    for (const [url] of content.matchAll(/https?:\/\/(?:[a-z0-9-]+\.)*askafter\.io\b[^\s"'<>\\)]*/gi)) {
      assert.equal(allowedPackageUrl(file, url), true, `${file.pathname}: ${url}`);
    }
  }
});

test("staging and arbitrary paths cannot pass the package URL check", () => {
  const translation = new URL("../translations/en.json", import.meta.url);
  assert.equal(allowedPackageUrl(translation, PRIVACY_NOTICE), true);
  for (const value of ["https://app.staging.askafter.io/connectors/zendesk/bootstrap", "https://askafter.io/connectors/zendesk/bootstrap", `${PRIVACY_NOTICE}?redirect=1`])
    assert.equal(allowedPackageUrl(translation, value), false);
  for (const value of ["https://app.staging.askafter.io/connectors/zendesk/bootstrap", "https://app.askafter.io/connectors/zendesk/admin/bootstrap", PRIVACY_NOTICE])
    assert.equal(allowedPackageUrl(manifestUrl, value), false);
});

test("English is the default and both installation catalogs meet the listing limits", async () => {
  const catalogs = await Promise.all(["en", "hu"].map(async (locale) =>
    JSON.parse(await readFile(new URL(`../translations/${locale}.json`, import.meta.url), "utf8"))));
  assert.deepEqual(Object.keys(catalogs[0].app).sort(), Object.keys(catalogs[1].app).sort());
  for (const { app } of catalogs) {
    assert.equal(app.name, "AskAfter");
    assert.ok(app.name.length <= 40);
    for (const key of ["name", "short_description", "long_description", "installation_instructions"]) {
      assert.equal(typeof app[key], "string");
      assert.ok(app[key].trim().length > 0);
    }
    assert.ok(app.short_description.length <= 80);
    // Zendesk allows 10,000 characters; ASK-144 keeps the stricter 3,000.
    assert.ok(app.long_description.length <= 3000);
    assert.ok(app.installation_instructions.length <= 3000);
    assert.match(app.long_description, /users:read/);
    assert.match(app.long_description, /webhooks:write/);
    assert.ok(app.long_description.includes(PRIVACY_NOTICE));
    assert.match(app.installation_instructions, /^1\. /m);
    assert.ok(app.installation_instructions.includes("support@askafter.io"));
  }
  assert.notEqual(catalogs[0].app.installation_instructions, catalogs[1].app.installation_instructions);
  // The final English UI labels, verbatim.
  for (const label of ["Connect", "Connection", "Automations", "Initialize automation draft", "Create rule", "Save rule to draft", "Publish", "Test rules", "Logs", "Disconnect integration"])
    assert.ok(catalogs[0].app.installation_instructions.includes(`**${label}**`), label);
});

function readPng(buffer) {
  assert.deepEqual([...buffer.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], "PNG signature");
  let offset = 8; let header; const data = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset); const type = buffer.toString("ascii", offset + 4, offset + 8);
    const chunk = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") header = { width: chunk.readUInt32BE(0), height: chunk.readUInt32BE(4), depth: chunk[8], colorType: chunk[9], interlace: chunk[12] };
    if (type === "IDAT") data.push(chunk);
    offset += 12 + length;
  }
  return { ...header, data: Buffer.concat(data) };
}

/** Alpha of the top-left pixel of an 8-bit, non-interlaced RGBA PNG. */
function topLeftAlpha(png) {
  assert.equal(png.depth, 8); assert.equal(png.colorType, 6); assert.equal(png.interlace, 0);
  const row = inflateSync(png.data).subarray(0, 1 + png.width * 4);
  // Filter 0, 1 and 3/4 reconstruct the first pixel of the first row unchanged
  // (no left/up neighbour); filter 2 adds the zero upper row.
  return row[4];
}

test("Marketplace brand assets have the required files, sizes and transparency", async () => {
  const asset = (name) => new URL(`../assets/${name}`, import.meta.url);
  for (const [name, size] of [["logo.png", 320], ["logo-small.png", 128]]) {
    const png = readPng(await readFile(asset(name)));
    assert.deepEqual([png.width, png.height], [size, size], name);
    assert.equal(topLeftAlpha(png), 0, `${name} has a transparent background`);
  }
  for (const index of [0, 1, 2]) {
    const png = readPng(await readFile(asset(`screenshot-${index}.png`)));
    assert.deepEqual([png.width, png.height], [1024, 768], `screenshot-${index}.png`);
  }
  await assert.rejects(access(asset("iframe.html")), "the unused local iframe demo is not shipped");
});

test("the nav bar icon is a single-colour SVG that Zendesk can recolour", async () => {
  const svg = await readFile(new URL("../assets/icon_nav_bar.svg", import.meta.url), "utf8");
  const viewBox = svg.match(/<svg[^>]*\sviewBox="([^"]+)"/)?.[1]?.trim().split(/\s+/).map(Number);
  assert.ok(viewBox && viewBox.length === 4, "viewBox is required");
  assert.equal(viewBox[2], viewBox[3], "square artboard");
  for (const forbidden of [/\sfill=/, /\sstroke=/, /Gradient/i, /<image/i, /<style/i, /style=/])
    assert.doesNotMatch(svg, forbidden);
});
