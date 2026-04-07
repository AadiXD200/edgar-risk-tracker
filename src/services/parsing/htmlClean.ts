/**
 * HTML normalization and cleaning utilities
 */

/**
 * Normalize unicode quotes and other characters
 */
export function normalizeUnicode(text: string): string {
  return text
    .replace(/[""]/g, '"') // Smart quotes to regular quotes
    .replace(/['']/g, "'") // Smart apostrophes to regular apostrophes
    .replace(/[–—]/g, '-') // En/em dashes to hyphens
    .replace(/\u00A0/g, ' ') // Non-breaking space to regular space
    .replace(/\u2009/g, ' ') // Thin space to regular space
    .replace(/\u202F/g, ' '); // Narrow no-break space to regular space
}

/**
 * Collapse multiple whitespace characters into single spaces
 */
export function collapseWhitespace(text: string): string {
  return text
    .replace(/\s+/g, ' ') // Multiple spaces to single space
    .replace(/\n\s*\n/g, '\n\n') // Multiple newlines to double newline
    .trim();
}

/**
 * Remove page numbers and repetitive headers
 */
export function removePageNumbers(text: string): string {
  // Remove patterns like "Page 1 of 100" or "Page 1"
  return text
    .replace(/Page\s+\d+\s+of\s+\d+/gi, '')
    .replace(/Page\s+\d+/gi, '')
    .replace(/^\d+\s*$/gm, ''); // Lines that are just numbers
}

/**
 * Remove common SEC boilerplate
 */
export function removeBoilerplate(text: string): string {
  const boilerplatePatterns = [
    /This document contains forward-looking statements.*?safe harbor/i,
    /The Private Securities Litigation Reform Act.*?safe harbor/i,
    /UNITED STATES\s+SECURITIES AND EXCHANGE COMMISSION\s+Washington, D\.C\.\s+\d+/i,
    /FORM\s+10-K\s+\(Mark One\)/i,
  ];

  let cleaned = text;
  for (const pattern of boilerplatePatterns) {
    cleaned = cleaned.replace(pattern, '');
  }

  return cleaned;
}

/**
 * Clean extracted text for diff comparison
 */
export function cleanText(text: string): string {
  let cleaned = text;

  // Normalize unicode
  cleaned = normalizeUnicode(cleaned);

  // Remove page numbers
  cleaned = removePageNumbers(cleaned);

  // Remove boilerplate
  cleaned = removeBoilerplate(cleaned);

  // Collapse whitespace
  cleaned = collapseWhitespace(cleaned);

  return cleaned.trim();
}

/**
 * Extract plain text from HTML while preserving structure
 */
export function htmlToText(html: string): string {
  // Basic HTML to text conversion
  // This is a simplified version - cheerio will be used in riskExtractor
  let text = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '') // Remove scripts
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '') // Remove styles
    .replace(/<[^>]+>/g, ' ') // Remove HTML tags
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");

  // Decode common HTML entities
  text = decodeURIComponent(text);

  return text;
}
