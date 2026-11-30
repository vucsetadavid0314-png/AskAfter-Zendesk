import { test } from "node:test";
import assert from "node:assert/strict";
import { cp, mkdir, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { tmpdir } from "node:os";
import { STAGING_ORIGIN, stagingManifest } from "../scripts/staging-package.mjs";

const manifest = JSON.parse(await readFile(new URL("../manifest.json", import.meta.url), "utf8"));

test("staging keeps the public app's signed paths but is private and on the staging origin", () => {
  const staging = stagingManifest(manifest);
  assert.equal(staging.private, true);
  assert.equal(staging.author.url, STAGING_ORIGIN);
  assert.equal(staging.author.email, manifest.author.email);
  assert.equal(staging.version, manifest.version);
  for (const key of ["ticket_sidebar", "nav_bar"]) {
    const location = staging.location.support[key];
    assert.equal(new URL(location.url).origin, STAGING_ORIGIN);
    assert.equal(new URL(location.url).pathname, new URL(manifest.location.support[key].url).pathname);
    assert.equal(location.signed, true);
  }
  assert.equal(manifest.private, false, "the source manifest is not changed");
});

test("preparation writes a complete private staging app source outside the Marketplace package", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "askafter-staging-test-"));
  try {
    await mkdir(path.join(root, "scripts"));
    for (const name of ["scripts/staging-package.mjs", "manifest.json", "assets", "translations"])
      await cp(fileURLToPath(new URL(`../${name}`, import.meta.url)), path.join(root, name), { recursive: true });
    execFileSync(process.execPath, [path.join(root, "scripts/staging-package.mjs")], { stdio: "pipe" });
    const directory = path.join(root, "tmp/staging");
    assert.deepEqual((await readdir(directory)).sort(), ["assets", "manifest.json", "translations"]);
    assert.deepEqual((await readdir(path.join(directory, "translations"))).sort(), ["en.json", "hu.json"]);
    const written = JSON.parse(await readFile(path.join(directory, "manifest.json"), "utf8"));
    assert.deepEqual(written, stagingManifest(manifest));
    assert.equal(JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8")).private, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});
