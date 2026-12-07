const STOP_WORDS = new Set([
  'of', 'the', 'and', 'in', 'for', 'at', 'to', 'on', 'by', 'with',
  'de', 'la', 'le', 'les', 'des', 'du', '&', '-', '/'
]);

/**
 * Generates a clean abbreviation/acronym for a long exhibitor name.
 * - Extracts parenthetical acronym if present, e.g. "Higher Colleges of Technology (HCT)" -> "HCT"
 * - Preserves short uppercase tokens (e.g. "RAK", "UAE", "GCC")
 * - Skips common stop words ("of", "the", "and", "in", "for", "&")
 */
export function abbreviateExhibitorName(fullName) {
  if (!fullName || typeof fullName !== 'string') return '';
  const trimmed = fullName.trim();
  if (!trimmed) return '';

  // 1. Check for an explicit acronym in parentheses, e.g. "(HCT)" or "(BUiD)"
  const parenMatch = trimmed.match(/\(([A-Za-z0-9&]{2,10})\)/);
  if (parenMatch) return parenMatch[1];

  // 2. Clean punctuation and split into words
  const cleaned = trimmed
    .replace(/\([^)]*\)/g, ' ')
    .replace(/['’]/g, '')
    .replace(/[^A-Za-z0-9\u0600-\u06FF\s-]/g, ' ');

  const rawWords = cleaned
    .split(/[\s-]+/)
    .map(w => w.trim())
    .filter(Boolean);

  if (rawWords.length <= 1) {
    return trimmed;
  }

  const significant = rawWords.filter(w => !STOP_WORDS.has(w.toLowerCase()));
  const words = significant.length > 0 ? significant : rawWords;

  if (words.length === 1) {
    return words[0];
  }

  const parts = words.map(w => {
    // Keep short all-uppercase acronyms like RAK, UAE, GCC, UK, US, IT
    if (/^[A-Z0-9]{2,4}$/.test(w)) {
      return w;
    }
    return w[0].toUpperCase();
  });

  const acronym = parts.join('');
  return acronym.length >= 2 ? acronym : trimmed;
}

/**
 * Estimates whether a text string fits inside a box (innerW x innerH) at a given fontSize
 * without mid-word breaks and within maxLines.
 */
function textFitsBox(text, fontSize, innerW, innerH, maxLines, isAllCaps = false) {
  // Conservative bold (font-weight: 800) width factors across OS fonts + PDF export
  const charFactor = isAllCaps ? 0.8 : 0.68;
  const charW = fontSize * charFactor;
  const lineH = fontSize * 1.25;
  const spaceW = charW * 0.4;

  // Split by whitespace and allow breaking after hyphens (e.g. "Goethe-Institut")
  const tokens = [];
  for (const part of text.split(/\s+/).filter(Boolean)) {
    const subParts = part.split(/(?<=-)/).filter(Boolean);
    subParts.forEach((sub, idx) => {
      tokens.push({ text: sub, hasLeadingSpace: idx === 0 });
    });
  }
  if (tokens.length === 0) return true;

  let lines = 1;
  let currentLineW = 0;

  for (const token of tokens) {
    const wordW = token.text.length * charW;
    // Reject if a single token overflows the box width
    if (wordW > innerW) {
      return false;
    }

    const gap = currentLineW > 0 && token.hasLeadingSpace ? spaceW : 0;
    if (currentLineW === 0) {
      currentLineW = wordW;
    } else if (currentLineW + gap + wordW <= innerW) {
      currentLineW += gap + wordW;
    } else {
      lines++;
      currentLineW = wordW;
      if (lines > maxLines) return false;
    }
  }

  return lines * lineH <= innerH;
}

/**
 * Computes the optimal display text and font size (px) for an occupied floor plan booth.
 * - If admin provided a custom shortName, uses it directly and scales it up cleanly.
 * - Otherwise tries to fit the full exhibitor name at a readable bold size (13px–22px, or 12px for short 1-2 word names).
 * - If the full name is too long for the booth box, auto-abbreviates it and scales it up.
 */
export function getOccupiedBoothLabel(name, shortName, bW, bH) {
  const fullName = String(name || '').trim();
  const customShort = String(shortName || '').trim();

  // Reserve space for 2px border, padding, and the upper-right booth number badge
  const padX = bW <= 85 ? 12 : 18;
  const padTop = bH <= 85 ? 18 : 24;
  const padBottom = bH <= 85 ? 6 : 10;

  const innerW = Math.max(28, bW - padX);
  const innerH = Math.max(20, bH - padTop - padBottom);
  const maxLines = bH <= 85 ? 2 : bH <= 140 ? 3 : 4;

  const pickLargestFont = (text, candidates, maxL, isAcronym = false) => {
    const isAllCaps = isAcronym || (text.length <= 10 && text === text.toUpperCase());
    for (const size of candidates) {
      if (textFitsBox(text, size, innerW, innerH, maxL, isAllCaps)) {
        return size;
      }
    }
    return null;
  };

  // 1. Explicit admin Short Name / Abbreviation override
  if (customShort) {
    const size = pickLargestFont(
      customShort,
      [30, 26, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10],
      customShort.includes(' ') ? maxLines : 1,
      !customShort.includes(' ')
    ) || 10;
    return { text: customShort, fontSize: size, isAbbreviated: customShort !== fullName };
  }

  // 2. Try to fit the complete full name at a clear, bold size
  // Short names (1-2 words, e.g. "Goethe-Institut") can go down to 12px; longer multi-word names abbreviate below 13px
  const wordCount = fullName.split(/[\s-]+/).filter(Boolean).length;
  const fullCandidates = wordCount <= 2
    ? [22, 20, 18, 16, 15, 14, 13, 12]
    : [22, 20, 18, 16, 15, 14, 13];

  const fullSize = pickLargestFont(fullName, fullCandidates, maxLines, false);
  if (fullSize !== null) {
    return { text: fullName, fontSize: fullSize, isAbbreviated: false };
  }

  // 3. Name is too long for this booth box -> use clean abbreviation scaled up boldly
  const abbr = abbreviateExhibitorName(fullName);
  const abbrSize = pickLargestFont(
    abbr,
    [30, 26, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10],
    abbr.includes(' ') ? maxLines : 1,
    true
  ) || 10;

  return { text: abbr, fontSize: abbrSize, isAbbreviated: abbr !== fullName };
}
