import { loadThemes } from "./themes.ts";

const lunaRoot = Bun.env.LUNA_ROOT;
if (!lunaRoot) throw new Error("Set LUNA_ROOT to the Luna checkout to use its theme schema");
for (const theme of await loadThemes(lunaRoot))
  console.log(
    `${theme.name}: complete ${theme.value.colors.mode} theme, bundled 4K wallpaper, minimum text contrast ${theme.minimum.toFixed(2)}:1`,
  );
