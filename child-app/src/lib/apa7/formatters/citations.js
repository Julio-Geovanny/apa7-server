const ONE_AUTHOR_RE = /\(([A-ZÁÉÍÓÚÑ][a-záéíóúñàèéìòù]+\s+(?:[A-Z]\.\s*)+?),\s*(\d{4})\)/;
const TWO_AUTHORS_RE = /\(([A-ZÁÉÍÓÚÑ][a-záéíóúñàèéìòù]+\s+(?:[A-Z]\.\s*)+?)\s+y\s+([A-ZÁÉÍÓÚÑ][a-záéíóúñàèéìòù]+\s+(?:[A-Z]\.\s*)+?),\s*(\d{4})\)/;
const THREE_OR_MORE_RE = /\(([A-ZÁÉÍÓÚÑ][a-záéíóúñàèéìòù]+\s+(?:[A-Z]\.\s*)+?)\s+et\s+al\.?,\s*(\d{4})\)/;
const NARRATIVE_RE = /([A-ZÁÉÍÓÚÑ][a-záéíóúñàèéìòù]+\s+(?:[A-Z]\.\s*)+(?:\s+y\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñàèéìòù]+\s+(?:[A-Z]\.\s*)+)?)\s*\((\d{4})\)/g;

export function detectCitations(text) {
  const citations = [];

  let match;
  while ((match = NARRATIVE_RE.exec(text)) !== null) {
    citations.push({
      type: 'narrative',
      authors: match[1].trim(),
      year: match[2],
      index: match.index,
      length: match[0].length,
    });
  }

  const standaloneRe = /\(([^)]+?)\s*,\s*(\d{4})\)/g;
  while ((match = standaloneRe.exec(text)) !== null) {
    const inner = match[1].trim();
    const year = match[2];
    const isNarrative = citations.some(c => c.type === 'narrative' && c.year === year && Math.abs(c.index - match.index) < 10);
    if (!isNarrative) {
      citations.push({
        type: 'parenthetical',
        raw: inner,
        year,
        index: match.index,
        length: match[0].length,
      });
    }
  }

  return citations;
}

export function formatCitationNarrative(authors, year) {
  return `${authors} (${year})`;
}

export function formatCitationParenthetical(authors, year) {
  return `(${authors}, ${year})`;
}

export function getCitationStyle(text) {
  const narrativeMatch = text.match(NARRATIVE_RE);
  const parentheticalMatch = text.match(/\([^)]+?\s*,\s*\d{4}\)/);
  if (narrativeMatch && parentheticalMatch) return 'mixed';
  if (narrativeMatch) return 'narrative';
  if (parentheticalMatch) return 'parenthetical';
  return 'none';
}
