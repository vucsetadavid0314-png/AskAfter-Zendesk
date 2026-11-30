#!/usr/bin/env node
import { cp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

// manifest.json is the public Marketplace app. Internal staging keeps a
// private copy of the same package that points at the staging Core origin.
export const STAGING_ORIGIN = "https://app.staging.askafter.io";

export function stagingManifest(manifest) {
  const staging = structuredClone(manifest);
  staging.private = true;
  staging.author = { ...staging.author, url: STAGING_ORIGIN };
  for (const location of Object.values(staging.location.support)) {
    location.url = new URL(new URL(location.url).pathname, STAGING_ORIGIN).toString();
  }
  return staging;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const directory = path.join(root, "tmp/staging");
  const manifest = stagingManifest(JSON.parse(await readFile(path.join(root, "manifest.json"), "utf8")));
  await rm(directory, { recursive: true, force: true });
  await mkdir(directory, { recursive: true });
  for (const name of ["assets", "translations"]) await cp(path.join(root, name), path.join(directory, name), { recursive: true });
  await writeFile(path.join(directory, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  console.log(`Staging app source: ${directory}`);
  console.log("Validate: zcli apps:validate tmp/staging");
  console.log("Package:  zcli apps:package tmp/staging");
  console.log("Update only the existing private development app with that archive; never submit it to the Marketplace.");
}
if (process.argv[1] && fileURLToPath(import.meta.url) === await realpath(process.argv[1]))
  await main().catch(error => { console.error(error.message); process.exitCode = 1; });
