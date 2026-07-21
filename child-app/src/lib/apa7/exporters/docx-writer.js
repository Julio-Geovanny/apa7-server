import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  Header, Footer, PageNumber, PageBreak, TabStopPosition, TabStopType,
  convertInchesToTwip, LevelFormat, NumberFormat } from 'docx';
import { APA7 } from '../rules.js';

function twips(inches) {
  return convertInchesToTwip(inches);
}

export async function generateDocx(apaDocument) {
  const { titlePage, body, references, meta } = apaDocument;
  const children = [];

  if (titlePage) {
    children.push(...buildTitlePage(titlePage, meta));
    children.push(new Paragraph({ children: [new TextRun({ text: '' })], pageBreakBefore: true }));
  }

  if (body?.blocks) {
    children.push(...buildBody(body, meta));
  }

  if (references?.entries?.length > 0) {
    children.push(new Paragraph({ children: [new TextRun({ text: '' })], pageBreakBefore: true }));
    children.push(...buildReferences(references.entries, meta));
  }

  const doc = new Document({
    styles: { default: { document: { run: { font: APA7.font, size: APA7.fontSize * 2 } } } },
    sections: [{
      properties: {
        page: {
          margin: {
            top: twips(APA7.margins.top),
            bottom: twips(APA7.margins.bottom),
            left: twips(APA7.margins.left),
            right: twips(APA7.margins.right),
          },
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ text: meta?.runningHead || '', font: APA7.font, size: APA7.fontSize * 2 })],
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.RIGHT,
              children: [new TextRun({ children: [PageNumber.CURRENT], font: APA7.font, size: APA7.fontSize * 2 })],
            }),
          ],
        }),
      },
      children,
    }],
  });

  const blob = await Packer.toBlob(doc);
  return blob;
}

function buildTitlePage(tp, meta) {
  const lines = [];

  for (let i = 0; i < 3; i++) {
    lines.push(new Paragraph({ spacing: { after: twips(APA7.lineSpacing * 0.2) }, children: [] }));
  }

  lines.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { after: twips(APA7.lineSpacing * 0.5) },
    children: [new TextRun({
      text: meta?.title || 'TÍTULO DEL DOCUMENTO',
      bold: true,
      font: APA7.font,
      size: APA7.fontSize * 2,
    })],
  }));

  lines.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: twips(APA7.lineSpacing * 0.3) }, children: [new TextRun({ text: meta?.author || 'Autor', font: APA7.font, size: APA7.fontSize * 2 })] }));

  const extras = [meta?.institution, meta?.course, meta?.professor, meta?.formattedDate].filter(Boolean);
  for (const extra of extras) {
    lines.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: twips(APA7.lineSpacing * 0.2) }, children: [new TextRun({ text: extra, font: APA7.font, size: APA7.fontSize * 2 })] }));
  }

  return lines;
}

function buildBody(body, meta) {
  const paragraphs = [];

  for (const block of body.blocks) {
    if (block.type === 'heading') {
      paragraphs.push(new Paragraph({
        heading: block.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
        spacing: { before: twips(APA7.lineSpacing * 0.5), after: twips(APA7.lineSpacing * 0.2) },
        children: [new TextRun({ text: block.text, bold: true, font: APA7.font, size: APA7.fontSize * 2 })],
      }));
    } else if (block.type === 'paragraph') {
      const runOptions = { font: APA7.font, size: APA7.fontSize * 2 };
      if (block.bold) runOptions.bold = true;
      if (block.italic) runOptions.italics = true;

      paragraphs.push(new Paragraph({
        indent: block.indent ? { firstLine: twips(APA7.indentFirstLine) } : undefined,
        spacing: { line: APA7.lineSpacing * 240 },
        alignment: AlignmentType.JUSTIFIED,
        children: [new TextRun({ ...runOptions, text: block.text })],
      }));
    } else if (block.type === 'listItem') {
      paragraphs.push(new Paragraph({
        bullet: { level: 0 },
        spacing: { line: APA7.lineSpacing * 240 },
        children: [new TextRun({ text: block.text, font: APA7.font, size: APA7.fontSize * 2 })],
      }));
    }
  }

  return paragraphs;
}

function buildReferences(entries, meta) {
  const refs = [];

  refs.push(new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: twips(APA7.lineSpacing * 0.5) },
    children: [new TextRun({ text: 'Referencias', bold: true, font: APA7.font, size: APA7.fontSize * 2 })],
  }));

  for (const entry of entries) {
    refs.push(new Paragraph({
      indent: { left: twips(APA7.hangingIndent), hanging: twips(APA7.hangingIndent) },
      spacing: { line: APA7.lineSpacing * 240 },
      children: [new TextRun({ text: entry.formatted || entry.text, font: APA7.font, size: APA7.fontSize * 2 })],
    }));
  }

  return refs;
}

export function downloadBlob(blob, filename = 'documento_apa7.docx') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
