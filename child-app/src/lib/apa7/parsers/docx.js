import * as mammoth from 'mammoth';

export async function parseDocx(arrayBuffer) {
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const plainText = result.value.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const blocks = parseHtmlToBlocks(result.value);
  return {
    text: plainText,
    blocks,
    lines: blocks.map(b => b.text).filter(l => l.trim()),
    warnings: result.messages?.filter(m => m.type === 'warning').map(m => m.message) || [],
  };
}

function parseHtmlToBlocks(html) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${html}</div>`, 'text/html');
  const container = doc.body.firstElementChild;
  if (!container) return [];

  const blocks = [];

  for (const child of container.childNodes) {
    if (child.nodeType === 3) {
      const t = child.textContent.trim();
      if (t) blocks.push({ type: 'paragraph', text: t });
      continue;
    }

    const tag = child.tagName?.toLowerCase();
    const headingMatch = tag?.match(/^h([1-6])$/);

    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: Math.min(parseInt(headingMatch[1]), 5),
        text: child.textContent.trim(),
      });
    } else if (tag === 'p') {
      const parsed = parseParagraphBlock(child);
      blocks.push(...parsed);
    } else if (tag === 'ul' || tag === 'ol') {
      for (const li of child.querySelectorAll('li')) {
        blocks.push({ type: 'listItem', text: li.textContent.trim() });
      }
    } else {
      const t = child.textContent.trim();
      if (t) blocks.push({ type: 'paragraph', text: t });
    }
  }

  return blocks;
}

function parseParagraphBlock(element) {
  const segments = [];
  let currentText = '';
  let currentBold = false;
  let currentItalic = false;

  function flush() {
    const t = currentText.trim();
    if (t) {
      segments.push({ text: t, bold: currentBold, italic: currentItalic });
    }
    currentText = '';
  }

  function walk(node) {
    if (node.nodeType === 3) {
      currentText += node.textContent;
    } else if (node.nodeType === 1) {
      const tag = node.tagName.toLowerCase();
      if (tag === 'strong' || tag === 'b') {
        flush();
        currentBold = true;
        for (const n of node.childNodes) walk(n);
        flush();
        currentBold = false;
      } else if (tag === 'em' || tag === 'i') {
        flush();
        currentItalic = true;
        for (const n of node.childNodes) walk(n);
        flush();
        currentItalic = false;
      } else {
        for (const n of node.childNodes) walk(n);
      }
    }
  }

  for (const node of element.childNodes) walk(node);
  flush();

  if (segments.length === 0) {
    const t = element.textContent.trim();
    return t ? [{ type: 'paragraph', text: t }] : [];
  }

  const hasAnyBold = segments.some(s => s.bold);
  const hasAnyItalic = segments.some(s => s.italic);
  const fullText = segments.map(s => s.text).join(' ');

  if (!hasAnyBold && !hasAnyItalic) {
    return [{ type: 'paragraph', text: fullText }];
  }

  return [{
    type: 'paragraph',
    text: fullText,
    bold: hasAnyBold || undefined,
    italic: hasAnyItalic || undefined,
    segments: segments.map(s => ({
      text: s.text,
      bold: s.bold || undefined,
      italic: s.italic || undefined,
    })),
  }];
}

export async function parseDocxWithStyles(arrayBuffer) {
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return {
    html: result.value,
    text: result.value.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(),
    warnings: result.messages?.filter(m => m.type === 'warning').map(m => m.message) || [],
  };
}
