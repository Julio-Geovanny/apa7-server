import * as mammoth from 'mammoth';

export async function parseDocx(arrayBuffer) {
  const result = await mammoth.extractRawText({ arrayBuffer });
  return {
    text: result.value,
    warnings: result.messages?.filter(m => m.type === 'warning').map(m => m.message) || [],
    lines: result.value.split('\n').filter(l => l.trim()),
  };
}

export async function parseDocxWithStyles(arrayBuffer) {
  const result = await mammoth.convertToHtml({ arrayBuffer });
  return {
    html: result.value,
    text: result.value.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(),
    warnings: result.messages?.filter(m => m.type === 'warning').map(m => m.message) || [],
  };
}
