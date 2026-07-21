export const APA7 = {
  font: 'Times New Roman',
  fontSize: 12,
  lineSpacing: 2.0,
  margins: {
    top: 1,
    bottom: 1,
    left: 1,
    right: 1,
  },
  indentFirstLine: 0.5,
  hangingIndent: 0.5,
  pageNumbers: 'topRight',
  runningHeadMaxChars: 50,

  titlePage: {
    titleFontSize: 12,
    titleBold: true,
    linesBeforeTitle: 3,
    spacingBetweenElements: 0,
  },

  headings: {
    1: { alignment: 'center', bold: true, italic: false, case: 'title' },
    2: { alignment: 'left', bold: true, italic: false, case: 'title' },
    3: { alignment: 'left', bold: true, italic: true, case: 'title' },
    4: { alignment: 'indented', bold: true, italic: false, case: 'title', endPeriod: true },
    5: { alignment: 'indented', bold: true, italic: true, case: 'title', endPeriod: true },
  },

  abstract: {
    wordMin: 150,
    wordMax: 250,
    label: 'Abstract',
    labelBold: true,
    noIndent: true,
    contentNoIndent: true,
  }  
};

export const MONTHS_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export const MONTHS_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
