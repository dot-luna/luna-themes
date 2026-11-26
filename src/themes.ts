import { readdir, readFile, realpath } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { verifyContrast } from "./contrast.ts";

/** Require authored values for every visual field; partial themes would inherit Tokyo Night. */
function complete({
  source,
  defaults,
  path = "theme",
}: {
  source: Record<string, unknown>;
  defaults: Record<string, unknown>;
  path?: string;
}) {
  for (const [key, value] of Object.entries(defaults)) {
    assert(Object.hasOwn(source, key), `${path}.${key} must be explicitly defined`);
    if (value && typeof value === "object" && !Array.isArray(value))
      complete({
        source: source[key] as Record<string, unknown>,
        defaults: value as Record<string, unknown>,
        path: `${path}.${key}`,
      });
  }
}

/** Use Luna's owning schema and resolver directly; this repository does not redefine the format. */
export async function loadThemes(lunaRoot: string) {
  const module = (name: string) =>
    pathToFileURL(resolve(lunaRoot, `packages/luna-api/src/modules/theme/${name}.ts`)).href;
  const [{ themeValues }, { defaults }] = await Promise.all([
    import(module("values")),
    import(module("defaults")),
  ]);
  const directory = resolve(import.meta.dir, "../themes");
  const names = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert(names.length > 0, "No themes found");
  const entries = [];
  for (const name of names) {
    const root = await realpath(join(directory, name));
    const source = await themeValues.read(root);
    complete({ source, defaults });
    assert(source.packages?.length > 0, `${name}: declare font packages`);
    const value = themeValues.resolve({ source, name });
    const { name: _name, ...resolved } = value;
    assert.deepEqual(resolved, source, `${name}: no visual defaults may be inherited`);
    assert.equal(
      value.appearance.opacity.active,
      1,
      `${name}: opaque surfaces keep text contrast stable`,
    );
    assert.equal(value.appearance.opacity.inactive, 1);
    const minimum = verifyContrast(value.colors);
    assert(value.wallpaper.sources.length > 0, `${name}: bundle at least one wallpaper`);
    for (const wallpaper of value.wallpaper.sources) {
      assert(!/^[a-z]+:/iu.test(wallpaper), `${name}: wallpaper must be bundled locally`);
      const path = await realpath(join(root, wallpaper));
      assert(path.startsWith(root + "/"), `${name}: wallpaper must stay inside its theme`);
      const png = await readFile(path);
      assert(
        png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
        `${name}: expected a PNG wallpaper`,
      );
      assert(
        png.readUInt32BE(16) >= 3840 && png.readUInt32BE(20) >= 2160,
        `${name}: wallpaper must be at least 4K`,
      );
    }
    await Promise.all([readFile(join(root, "LICENSE")), readFile(join(root, "CREDS.md"))]);
    entries.push({ name, source, value, minimum, root });
  }
  assert.equal(
    entries.filter((entry) => entry.value.colors.mode === "light").length,
    1,
    "Keep one light theme",
  );
  return entries;
}
