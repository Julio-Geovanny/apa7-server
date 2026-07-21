export function formatToApa7(text, title, author) {
  const lines = text.trim().split('\n').filter(l => l.trim());
  if (lines.length === 0) return '';

  const titlePage = [
        '',
        title || 'Título del Documento',
        '',
        author || 'Autor',
        'Universidad',
        'Curso',
        'Profesor',
        new Date().toLocaleDateString('es-ES'),
        '',
        '---',
        '',
  ].join('\n');

  const body = lines.map(line => {
    const trimmed = line.trim();
    if (trimmed.length === 0) return '';
    return `    ${trimmed}`;
  }).join('\n\n');

  const references = [
    '',
    '---',
    '',
    'Referencias',
    '',
    'Apellido, A. A. (Año). Título del libro. Editorial.',
  ].join('\n');

  return `${titlePage}\n\n${body}\n\n${references}`;
}

export function extractTextFromDocx(arrayBuffer) {
  const mammoth = window.Mammoth;
  if (!mammoth) throw new Error('Mammoth library not loaded');
  return mammoth.extractRawText({ arrayBuffer });
}
