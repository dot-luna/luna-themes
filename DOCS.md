# Using themes

Each `themes/<name>/` folder is a complete Luna theme. Install a folder with
`luna theme install themes/<name>`; use `--force` to replace an installed copy.
`luna theme set <name>` selects its authored dark or light palette.
Installation imports the bundled PNG but does not select it. Run
`luna wallpaper set <name>.png` to use it.

| Theme folder       | Mode  | UI font   | Mono font               |
| ------------------ | ----- | --------- | ----------------------- |
| `tokyo-night`      | Dark  | Outfit    | Iosevka Nerd Font       |
| `catppuccin-mocha` | Dark  | Inter     | JetBrainsMono Nerd Font |
| `gruvbox-dark`     | Dark  | Noto Sans | Iosevka Nerd Font       |
| `nord`             | Dark  | Inter     | FiraCode Nerd Font      |
| `catppuccin-latte` | Light | Inter     | JetBrainsMono Nerd Font |

Font packages are declared in each `theme.jsonc` and installed by Luna.
Outfit uses the AUR and needs Yay; the other font packages use Pacman.
Wallpapers include a 3840 × 2160 PNG and its editable SVG source.

All visual fields are explicit. Colors do not depend on Tokyo Night defaults.
Surfaces are opaque to keep text readable against every wallpaper. Active text
and semantic fill pairs meet 4.5:1 contrast across the four Luna surfaces.
Disabled text and decorative dividers are excluded from the text threshold.
The text threshold follows [WCAG contrast guidance](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
These are Luna adaptations; per-theme [credits](CREDS.md) list palette adjustments.

## Checks

Use a Luna checkout with the Settings mock and its dependencies available.
The checks import Luna's owning theme schema and resolver rather than a separate schema.

```sh
LUNA_ROOT=/path/to/luna-next bun run check
LUNA_ROOT=/path/to/luna-next bun test
LUNA_ROOT=/path/to/luna-next bun run review
```

Tests use temporary homes and fake package/GSettings commands. They check actual
Luna installation and selection without changing the desktop. `review` needs
Qt 6's `qmltestrunner`, Fontconfig and the declared fonts. It renders the existing
Luna Settings components at three window sizes and saves captures under `review/`.
Missing fonts fail instead of silently using substitutes. To avoid installing fonts,
set `LUNA_THEME_FONT_DIR` to a directory containing extracted font files.
The renderer uses those files only in its own process.

The SVGs can be exported again with `rsvg-convert --output wallpaper.png wallpaper.svg`.
Luna's current installer and Settings application are unchanged by this repository.
