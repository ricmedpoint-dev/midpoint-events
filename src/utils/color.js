/**
 * Normalizes a color string to ensure it is valid CSS.
 * If a hex color is provided without a leading '#', it prepends '#'.
 * If invalid or empty, returns the fallback color.
 *
 * @param {string} color - The input color string (e.g. '652D89', '#652D89', 'rgb(...)')
 * @param {string} fallback - The fallback color (defaults to '#E31E24')
 * @returns {string} Normalized color string
 */
export function normalizeColor(color, fallback = '#E31E24') {
  if (!color || typeof color !== 'string') return fallback;
  const trimmed = color.trim();
  if (!trimmed) return fallback;

  // 3, 4, 6, or 8 character hex code without '#'
  if (/^[0-9a-fA-F]{3,8}$/.test(trimmed)) {
    return `#${trimmed}`;
  }

  return trimmed;
}
