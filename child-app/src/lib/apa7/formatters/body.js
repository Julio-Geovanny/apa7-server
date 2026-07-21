const HEADING_RE = /^(Introducción|Introducción|Método|Metodología|Resultados|Discusión|Conclusiones|Referencias|Abstract|Resumen|Anexos|Apéndice|Agradecimientos)[:\.\s]*$/i;
const HEADING_NUM_RE = /^(1\.|2\.|3\.|4\.|5\.|I\.|II\.|III\.|IV\.|V\.|VI\.)\s+.+/;
const SHORT_LINE_RE = /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){0,4}[:\.]?\s*$/;

function detectLineType(line, index, lines) {
  const trimmed = line.trim();

  if (!trimmed) return { type: 'blank', text: '' };

  if (HEADING_RE.test(trimmed)) {
    const level = trimmed.match(/^(Resumen|Abstract)$/i) ? 1 : 1;
    return { type: 'heading', text: trimmed, level };
  }

  if (HEADING_NUM_RE.test(trimmed)) {
    return { type: 'heading', text: trimmed, level: 1 };
  }

  if (trimmed.length < 80 && SHORT_LINE_RE.test(trimmed) && lines.filter(l => l.trim()).length > 1 && index < lines.length - 1) {
    const nextLine = lines[index + 1]?.trim();
    if (nextLine && nextLine.length > 0) {
      return { type: 'heading', text: trimmed, level: 2 };
    }
  }

  if (trimmed.startsWith('•') || trimmed.startsWith('-') || trimmed.startsWith('*')) {
    return { type: 'listItem', text: trimmed.substring(1).trim() };
  }

  if (/^\d+\.\s/.test(trimmed)) {
    return { type: 'numberedItem', text: trimmed.replace(/^\d+\.\s*/, ''), number: trimmed.match(/^\d+/)[0] };
  }

  return { type: 'paragraph', text: trimmed };
}

function detectCitationFlavor(text) {
  const narrativeRe = /^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+y\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?(?:\s+et\s+al\.)?)\s*\((\d{4})\)/;
  const parentheticalRe = /\(([^)]+?)\s*,\s*(\d{4}(?:,\s*\d{4})*)\)/g;

  const narrative = text.match(narrativeRe);
  const parenthetical = text.match(parentheticalRe);

  return { hasNarrative: !!narrative, hasParenthetical: !!parenthetical, narrative, parenthetical };
}

export function formatBody(rawLines, options = {}) {
  const { addIndent = true, detectHeadings = true, language = 'es' } = options;

  const blocks = [];
  const lines = rawLines.map(l => l.trim()).filter(l => l.length > 0);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const detected = detectLineType(line, i, lines);

    if (detected.type === 'heading') {
      blocks.push({ type: 'heading', text: detected.text, level: detected.level });
      continue;
    }

    if (detected.type === 'blank') {
      continue;
    }

    let text = detected.text;

    const citations = detectCitationFlavor(text);
    if (citations.hasParenthetical) {
      text = text.replace(/\(([^)]+?)\s*,\s*(\d{4}(?:,\s*\d{4})*)\)/g, (_m, author, year) => {
        return `(${author.trim()}, ${year})`;
      });
    }
    if (citations.hasNarrative) {
      text = text.replace(/^([A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\s+y\s+[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+)?(?:\s+et\s+al\.)?)\s*\((\d{4})\)/, (_m, author, year) => {
        return `${author} (${year})`;
      });
    }

    blocks.push({ type: 'paragraph', text, indent: addIndent });
  }

  return { type: 'body', blocks, lineCount: blocks.length };
}
