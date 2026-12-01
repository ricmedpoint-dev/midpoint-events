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

  // 3-digit hex code with or without '#' -> expand to 6-digit hex for <input type="color"> and contrast math
  const shortHexMatch = trimmed.match(/^#?([0-9a-fA-F]{3})$/);
  if (shortHexMatch) {
    const [r, g, b] = shortHexMatch[1];
    return `#${r}${r}${g}${g}${b}${b}`;
  }

  // 4, 6, or 8 character hex code without '#'
  if (/^[0-9a-fA-F]{4,8}$/.test(trimmed)) {
    return `#${trimmed}`;
  }

  return trimmed;
}

function normalizeTierLabel(label) {
  if (!label || typeof label !== 'string') return '';
  const cleaned = label.trim().toLowerCase().replace(/\/s$/i, '').replace(/\s+/g, ' ');
  if (
    cleaned === 'others / participations' ||
    cleaned === 'others/participations' ||
    cleaned === 'participations'
  ) {
    return 'participations';
  }
  return cleaned;
}

/**
 * Finds a matching sponsor tier by label (case-insensitive, tolerant of '/s' suffix
 * and 'Participations' / 'Others / Participations' variations) and normalizes its color.
 *
 * @param {Array} sponsorTiers
 * @param {string} label
 * @returns {object|null}
 */
export function findMatchingTier(sponsorTiers, label) {
  if (!Array.isArray(sponsorTiers) || !label) return null;

  const exact = sponsorTiers.find(t => t?.label === label);
  if (exact) {
    return { ...exact, color: normalizeColor(exact.color, '#adb5bd') };
  }

  const target = normalizeTierLabel(label);
  if (!target) return null;

  const matched = sponsorTiers.find(t => normalizeTierLabel(t?.label) === target);
  return matched ? { ...matched, color: normalizeColor(matched.color, '#adb5bd') } : null;
}
