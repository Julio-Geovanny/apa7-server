let pdfjsLib = null;

async function loadPdfJs() {
  if (pdfjsLib) return pdfjsLib;
  const module = await import('pdfjs-dist');
  pdfjsLib = module;
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs';
  return pdfjsLib;
}

export async function parsePdf(arrayBuffer) {
  const pdfjs = await loadPdfJs();

  const data = new Uint8Array(arrayBuffer);
  const doc = await pdfjs.getDocument({ data }).promise;

  const pages = [];
  const totalPages = doc.numPages;

  for (let i = 1; i <= totalPages; i++) {
    const page = await doc.getPage(i);
    const textContent = await page.getTextContent();

    const items = textContent.items.map(item => ({
      text: item.str,
      x: item.transform[4],
      y: item.transform[5],
      fontSize: Math.round((item.transform[0] || 0) * 100) / 100,
    }));

    const groupedByLine = groupItemsByLine(items);
    const pageLines = groupedByLine.map(line => line.map(item => item.text).join(' ').trim()).filter(l => l);

    pages.push({
      pageNumber: i,
      lines: pageLines,
      text: pageLines.join('\n'),
      items,
    });
  }

  doc.destroy();
  return {
    pages,
    totalPages,
    text: pages.map(p => p.text).join('\n').trim(),
    lines: pages.flatMap(p => p.lines),
  };
}

function groupItemsByLine(items, tolerance = 5) {
  if (items.length === 0) return [];

  const sorted = [...items].sort((a, b) => b.y - a.y);
  const lines = [];
  let currentLine = [sorted[0]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    if (Math.abs(curr.y - prev.y) < tolerance) {
      currentLine.push(curr);
    } else {
      currentLine.sort((a, b) => a.x - b.x);
      lines.push(currentLine);
      currentLine = [curr];
    }
  }

  if (currentLine.length > 0) {
    currentLine.sort((a, b) => a.x - b.x);
    lines.push(currentLine);
  }

  return lines;
}

export function parsePdfPageText(page) {
  if (!page?.items) return '';
  const grouped = groupItemsByLine(page.items);
  return grouped.map(line => line.map(item => item.text).join(' ').trim()).join('\n');
}
