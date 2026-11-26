import { expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { contrast, verifyContrast } from "../src/contrast.ts";
import { loadThemes } from "../src/themes.ts";

const lunaRoot = Bun.env.LUNA_ROOT;
if (!lunaRoot) throw new Error("Set LUNA_ROOT to the Luna checkout before running theme tests");
const themes = await loadThemes(lunaRoot);
const { Luna } = await import(
  pathToFileURL(resolve(lunaRoot, "packages/luna-api/src/index.ts")).href
);
const { ThemeFixture } = await import(
  pathToFileURL(resolve(lunaRoot, "packages/luna-api/tests/fixtures/theme-fixture.ts")).href
);

test("the approved collection has four dark themes and one Latte light theme", () => {
  expect(themes.map((theme) => theme.name)).toEqual([
    "catppuccin-latte",
    "catppuccin-mocha",
    "gruvbox-dark",
    "nord",
    "tokyo-night",
  ]);
  expect(
    themes.filter((theme) => theme.value.colors.mode === "light").map((theme) => theme.name),
  ).toEqual(["catppuccin-latte"]);
});

test("the contrast audit rejects unreadable text and fill pairs", () => {
  expect(contrast("#000000", "#ffffff")).toBe(21);
  expect(contrast("#ffffff", "#000000")).toBe(21);
  const colors = themes[0]!.value.colors;
  expect(() => verifyContrast({ ...colors, foreground: colors.background })).toThrow(
    "foreground on background",
  );
  expect(() => verifyContrast({ ...colors, accent_foreground: colors.accent })).toThrow(
    "accent_foreground on accent",
  );
});

for (const theme of themes) {
  test(`${theme.name}: Luna installs exact source, fonts and bundled wallpaper in an isolated home`, async () => {
    // Reuse Luna's package/GSettings doubles; this test never installs fonts or changes the desktop.
    const fixture = new ThemeFixture();
    fixture.env.SELF_INSTALLED_JSON = join(fixture.root, "installed-packages.json");
    try {
      const installed = await Luna.theme.install(theme.root, fixture.options);
      expect(installed.succes, JSON.stringify(installed)).toBe(true);
      const source = await readFile(join(theme.root, "theme.jsonc"), "utf8");
      expect(fixture.read(join(fixture.libraryDir, theme.name, "theme.jsonc"))).toBe(source);
      const selected = await Luna.theme.set(theme.name, fixture.options);
      expect(selected.succes, JSON.stringify(selected)).toBe(true);
      expect(selected.data).toEqual(theme.value);
      const records = fixture
        .read(fixture.env.SELF_LOG)
        .trim()
        .split("\n")
        .map((line: string) => JSON.parse(line));
      for (const pkg of theme.source.packages)
        expect(
          records.some(
            (record: { args: string[] }) =>
              record.args.includes("-S") && record.args.includes(pkg.name),
          ),
        ).toBe(true);
      expect(fixture.read(join(fixture.libraryDir, theme.name, "LICENSE"))).toBe(
        await readFile(join(theme.root, "LICENSE"), "utf8"),
      );
      for (const source of theme.value.wallpaper.sources) {
        const expected = await readFile(join(theme.root, source));
        const imported = await readFile(join(fixture.wallpaperDir, source.split("/").at(-1)));
        expect(imported.equals(expected)).toBe(true);
      }
      expect(await readFile(join(theme.root, "theme.jsonc"), "utf8")).toBe(source);
    } finally {
      fixture.dispose();
    }
  });
}
