/** WCAG relative luminance for a six-digit sRGB color, after theme schema validation. */
function luminance(color: string): number {
  return [0.2126, 0.7152, 0.0722].reduce((total, weight, index) => {
    const channel = Number.parseInt(color.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return (
      total + weight * (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}

export function contrast(first: string, second: string): number {
  const values = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (values[1]! + 0.05) / (values[0]! + 0.05);
}

/** Text on every surface and text on semantic fills must remain readable at normal sizes. */
export function verifyContrast(colors: Record<string, string>): number {
  let minimum = Infinity;
  const check = (text: string, background: string) => {
    const ratio = contrast(colors[text]!, colors[background]!);
    if (ratio < 4.5)
      throw new Error(`${text} on ${background}: ${ratio.toFixed(2)}:1 (needs 4.5:1)`);
    minimum = Math.min(minimum, ratio);
  };
  const surfaces = ["background", "dark_background", "darker_background", "lighter_background"];
  const text = [
    "foreground",
    "bright_foreground",
    "light_foreground",
    "comment",
    "link",
    "link_emphasis",
  ];
  const roles = [
    "accent",
    "secondary_accent",
    "selection",
    "error",
    "warning",
    "notice",
    "success",
    "info",
  ];
  for (const role of roles) {
    check(`${role}_foreground`, role);
    if (role !== "selection") text.push(role);
    if (colors[`${role}_emphasis`]) text.push(`${role}_emphasis`);
  }
  for (const foreground of text) for (const background of surfaces) check(foreground, background);
  return minimum;
}
