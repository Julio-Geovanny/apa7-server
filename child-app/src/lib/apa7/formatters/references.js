const REFERENCE_TYPES = [
  { re: /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+,\s+[A-Z]\.?\s*[A-Z]?\.?)\s*\((\d{4})\)\.\s*(.+?)\.\s*(.+?):\s*(.+)/, type: 'book' },
  { re: /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+,\s+[A-Z]\.?\s*[A-Z]?\.?)\s*\((\d{4})\)\.\s*(.+?)\.\s*(.+?),\s*(\d+\((\d+)\)),\s*(\d+–?\d*)/, type: 'journal' },
  { re: /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+,\s+[A-Z]\.?\s*[A-Z]?\.?)\s*\((\d{4})\)\.\s*(.+?)\.\s*(.+?)\.\s*(?:URL|doi:)\s*(.+)/, type: 'webpage' },
  { re: /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+,\s+[A-Z]\.?\s*[A-Z]?\.?)\s*\((\d{4})\)\.\s*(.+?)\./, type: 'generic' },
];

export function detectReferenceType(text) {
  for (const rule of REFERENCE_TYPES) {
    const match = text.match(rule.re);
    if (match) return { type: rule.type, match };
  }
  return { type: 'unknown', match: null };
}

export function formatReferenceEntry(text) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const authorMatch = trimmed.match(/^([A-ZÁÉÍÓÚÑ][^()]*?)\s*\((\d{4})\)/);
  if (!authorMatch) return { text: trimmed, formatted: trimmed, valid: false };

  const author = authorMatch[1].trim();
  const year = authorMatch[2];
  const rest = trimmed.substring(authorMatch[0].length).trim();

  let formatted = `${author} (${year})`;

  if (rest) {
    const titleMatch = rest.match(/^\.\s*(.+?)\.(?:\s+(.+))?$/);
    if (titleMatch) {
      const title = titleMatch[1].trim();
      const source = titleMatch[2] ? titleMatch[2].trim() : '';
      formatted = `${author} (${year}). ${title}.`;
      if (source) formatted += ` ${source}`;
    } else {
      formatted += `. ${rest}`;
    }
  }

  return { text: trimmed, formatted, valid: true };
}

export function sortReferences(entries) {
  return entries.sort((a, b) => {
    const aAuthor = a.match(/^([A-ZÁÉÍÓÚÑ])/)?.[1] || '';
    const bAuthor = b.match(/^([A-ZÁÉÍÓÚÑ])/)?.[1] || '';
    const cmp = aAuthor.localeCompare(bAuthor, 'es');
    if (cmp !== 0) return cmp;

    const aYear = a.match(/\((\d{4})\)/)?.[1] || '0';
    const bYear = b.match(/\((\d{4})\)/)?.[1] || '0';
    return parseInt(aYear) - parseInt(bYear);
  });
}

export function extractReferences(lines) {
  const refs = [];
  let inReferences = false;
  let currentRef = '';

  for (const line of lines) {
    const trimmed = line.trim();

    if (/^(Referencias|References|Bibliografía|Bibliography)$/i.test(trimmed)) {
      inReferences = true;
      continue;
    }

    if (!inReferences) continue;
    if (!trimmed) {
      if (currentRef) {
        refs.push(currentRef);
        currentRef = '';
      }
      continue;
    }

    const startsWithAuthor = /^[A-ZÁÉÍÓÚÑ]/.test(trimmed);

    if (startsWithAuthor && currentRef && trimmed.length > 20) {
      refs.push(currentRef);
      currentRef = trimmed;
    } else {
      currentRef += (currentRef ? ' ' : '') + trimmed;
    }
  }

  if (currentRef) refs.push(currentRef);

  return refs.map(r => formatReferenceEntry(r)).filter(Boolean);
}
