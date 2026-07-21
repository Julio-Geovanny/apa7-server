import { formatTitlePage } from './formatters/title-page.js';
import { formatBody } from './formatters/body.js';
import { detectCitations } from './formatters/citations.js';
import { extractReferences, sortReferences } from './formatters/references.js';
import { generateDocx, downloadBlob } from './exporters/docx-writer.js';
import { parseDocx } from './parsers/docx.js';
import { parsePdf } from './parsers/pdf.js';
import { ocrImageFromFile, ocrImageFromUrl, terminateOcr } from './parsers/ocr.js';

export class Apa7Engine {
  constructor(options = {}) {
    this.options = {
      language: 'es',
      addTitlePage: true,
      detectHeadings: true,
      ...options,
    };
    this.state = {
      originalText: '',
      lines: [],
      titlePage: null,
      body: null,
      references: null,
      citations: [],
      meta: {},
    };
  }

  setMeta(meta) {
    this.state.meta = { ...this.state.meta, ...meta };
  }

  async parseFile(file) {
    const name = file.name.toLowerCase();

    if (name.endsWith('.docx')) {
      return this.parseDocxFile(file);
    }
    if (name.endsWith('.pdf')) {
      return this.parsePdfFile(file);
    }
    if (/\.(png|jpg|jpeg|gif|bmp|webp)$/i.test(name)) {
      return this.parseImageFile(file);
    }
    return this.parseTextFile(file);
  }

  async parseDocxFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await parseDocx(arrayBuffer);
    this.state.originalText = result.text;
    this.state.lines = result.lines;
    this.state.sourceType = 'docx';
    this.state.sourceName = file.name;
    return result;
  }

  async parsePdfFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const result = await parsePdf(arrayBuffer);
    this.state.originalText = result.text;
    this.state.lines = result.lines;
    this.state.sourceType = 'pdf';
    this.state.sourceName = file.name;
    return result;
  }

  async parseImageFile(file) {
    const result = await ocrImageFromFile(file, {
      logger: (msg) => {
        if (this._progressCallback) this._progressCallback(msg);
      },
    });
    this.state.originalText = result.text;
    this.state.lines = result.lines.map(l => l.text);
    this.state.sourceType = 'image';
    this.state.sourceName = file.name;
    this.state.ocrConfidence = result.confidence;
    return result;
  }

  async parseTextFile(file) {
    const text = await file.text();
    this.state.originalText = text;
    this.state.lines = text.split('\n').filter(l => l.trim());
    this.state.sourceType = 'text';
    this.state.sourceName = file.name;
    return { text, lines: this.state.lines };
  }

  setRawText(text) {
    this.state.originalText = text;
    this.state.lines = text.split('\n').filter(l => l.trim());
    this.state.sourceType = 'paste';
    this.state.sourceName = 'texto_pegado';
  }

  onProgress(callback) {
    this._progressCallback = callback;
  }

  format() {
    const meta = {
      title: this.state.meta.title || this.state.sourceName?.replace(/\.\w+$/, '') || 'Documento sin título',
      author: this.state.meta.author || 'Autor',
      institution: this.state.meta.institution || '',
      course: this.state.meta.course || '',
      professor: this.state.meta.professor || '',
      language: this.options.language,
    };

    if (this.options.addTitlePage) {
      this.state.titlePage = formatTitlePage(meta);
    }

    const detectedRefs = extractReferences(this.state.lines);
    const bodyLines = detectedRefs.length > 0
      ? this.state.lines.slice(0, this.state.lines.indexOf(
          this.state.lines.find(l => /^(Referencias|References|Bibliografía|Bibliography)$/i.test(l))
        ))
      : this.state.lines;

    this.state.body = formatBody(bodyLines, {
      addIndent: true,
      detectHeadings: this.options.detectHeadings,
      language: this.options.language,
    });

    if (detectedRefs.length > 0) {
      const sorted = sortReferences(detectedRefs.map(r => r.text));
      this.state.references = {
        entries: sorted.map(text => ({ text, formatted: text, valid: true })),
      };
    }

    const allText = this.state.lines.join(' ');
    this.state.citations = detectCitations(allText);

    return {
      titlePage: this.state.titlePage,
      body: this.state.body,
      references: this.state.references,
      citations: this.state.citations,
      meta,
    };
  }

  async exportDocx() {
    const doc = this.format();
    const blob = await generateDocx(doc);
    const name = (this.state.sourceName?.replace(/\.\w+$/, '') || 'documento') + '_APA7.docx';
    downloadBlob(blob, name);
    return blob;
  }

  getFormattedText() {
    const result = this.format();
    const lines = [];

    if (result.titlePage) {
      lines.push(...result.titlePage.lines);
      lines.push('');
      lines.push('---');
      lines.push('');
    }

    if (result.body?.blocks) {
      for (const block of result.body.blocks) {
        if (block.type === 'heading') {
          lines.push('');
          lines.push(block.text);
          lines.push('');
        } else if (block.type === 'paragraph') {
          const indent = block.indent ? '    ' : '';
          lines.push(indent + block.text);
          lines.push('');
        } else if (block.type === 'listItem') {
          lines.push(`  • ${block.text}`);
        }
      }
    }

    if (result.references?.entries?.length > 0) {
      lines.push('');
      lines.push('---');
      lines.push('');
      lines.push('Referencias');
      lines.push('');
      for (const entry of result.references.entries) {
        lines.push(entry.formatted);
        lines.push('');
      }
    }

    if (this.state.citations?.length > 0) {
      lines.push('');
      lines.push('---');
      lines.push('');
      lines.push('Citas detectadas: ' + this.state.citations.length);
    }

    return lines.join('\n');
  }
}
