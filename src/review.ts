import { mkdir, mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { loadThemes } from "./themes.ts";

const lunaRoot = Bun.env.LUNA_ROOT;
if (!lunaRoot)
  throw new Error("Set LUNA_ROOT to the Luna checkout before rendering the native Settings review");
const themes = await loadThemes(lunaRoot);
const output = resolve(import.meta.dir, "../review");
await mkdir(output, { recursive: true });
const temporary = await mkdtemp(join(tmpdir(), "luna-theme-review-"));
try {
  const env: Record<string, string | undefined> = {
    ...Bun.env,
    QT_QPA_PLATFORM: "offscreen",
    QT_QUICK_BACKEND: "rhi",
    QSG_RHI_BACKEND: "opengl",
  };
  if (Bun.env.LUNA_THEME_FONT_DIR) {
    const xml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const fontConfig = join(temporary, "fonts.conf");
    await writeFile(
      fontConfig,
      `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig><include>/etc/fonts/fonts.conf</include><dir>${xml(resolve(Bun.env.LUNA_THEME_FONT_DIR))}</dir><cachedir>${xml(join(temporary, "font-cache"))}</cachedir></fontconfig>`,
    );
    env.FONTCONFIG_FILE = fontConfig;
  }
  for (const family of new Set(
    themes.flatMap((theme) => Object.values(theme.value.fonts) as string[]),
  )) {
    const child = Bun.spawn(["fc-match", "--format", "%{family}", family], {
      env,
      stdout: "pipe",
      stderr: "pipe",
    });
    const [code, match] = await Promise.all([child.exited, new Response(child.stdout).text()]);
    if (code !== 0 || !match.split(",").includes(family))
      throw new Error(
        `Font '${family}' is unavailable (matched '${match}'). Install its declared package or point LUNA_THEME_FONT_DIR at extracted font files.`,
      );
  }
  const library = themes.map((theme) => ({
    ...theme.value,
    root: pathToFileURL(theme.root + "/").href,
  }));
  const input = join(temporary, "tst_review.qml");
  const template = await readFile(resolve(import.meta.dir, "../tests/tst_review.qml.in"), "utf8");
  await writeFile(
    input,
    template
      .replace("__THEMES__", JSON.stringify(library))
      .replace(
        "__SETTINGS__",
        JSON.stringify(
          pathToFileURL(resolve(lunaRoot, "src/luna-settings/src/shell/SettingsView.qml")).href,
        ),
      )
      .replace("__OUTPUT__", JSON.stringify(output)),
  );
  const child = Bun.spawn(["/usr/lib/qt6/bin/qmltestrunner", "-input", input], {
    env,
    stdout: "pipe",
    stderr: "pipe",
    timeout: 30_000,
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  if (code !== 0 || /QWARN|ReferenceError|TypeError/.test(stdout + stderr))
    throw new Error(`Native review failed (${code})\n${stdout}\n${stderr}`);
  await writeFile(
    join(output, "index.html"),
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna themes review</title>
<style>body{margin:0;background:#17181d;color:#eee;font:15px system-ui,sans-serif}main{max-width:1120px;margin:auto;padding:32px 24px}h1{font-size:24px}h2{font-size:18px}a{color:#b8c9ff}section{margin:28px 0 44px}figure{margin:0}img{display:block;max-width:100%;height:auto;border-radius:12px}.wallpaper{width:100%;max-height:420px;object-fit:cover}summary{cursor:pointer;padding:15px 0}details img{width:1000px}p{color:#bfc3d2}.swatches{display:flex;gap:6px;margin:14px 0}.swatches span{height:24px;flex:1;border-radius:5px}</style>
<main><h1>Luna themes</h1><p>Four dark themes and one light theme. Each includes a complete config, fonts and a bundled 4K wallpaper. Native captures use Luna's existing Settings components.</p>
${themes
  .map(
    (
      theme,
    ) => `<section><h2>${theme.name}</h2><p>${theme.value.colors.mode} · ${theme.value.fonts.ui} / ${theme.value.fonts.mono} · minimum checked contrast ${theme.minimum.toFixed(2)}:1</p>
<div class="swatches" aria-label="Main palette">${["accent", "secondary_accent", "background", "lighter_background", "foreground", "error", "success", "warning"].map((role) => `<span style="background:${theme.value.colors[role]}" title="${role}: ${theme.value.colors[role]}"></span>`).join("")}</div>
<a href="../themes/${theme.name}/wallpapers/${theme.name}.png"><img class="wallpaper" src="../themes/${theme.name}/wallpapers/${theme.name}.png" alt="${theme.name} wallpaper"></a>
<details><summary>Settings UI</summary><img src="${theme.name}-settings.png" alt="${theme.name} in Luna Settings"></details>
<details><summary>Dialog and validation colors</summary><img src="${theme.name}-dialog.png" alt="${theme.name} dialog with a validation error"></details>
<a href="../themes/${theme.name}/theme.jsonc">Theme config</a> · <a href="../themes/${theme.name}/CREDS.md">Credits</a></section>`,
  )
  .join("\n")}</main></html>`,
  );
  console.log(stdout.trim());
  console.log(`Native Settings captures: ${output}`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
