export function formatTitlePage(meta) {
  const {
    title = 'Título del Documento',
    author = 'Autor',
    institution = '',
    course = '',
    professor = '',
    date = new Date(),
    language = 'es',
  } = meta;

  const lines = ['', '', ''];

  lines.push(title.toUpperCase());

  lines.push('', author);

  if (institution) lines.push(institution);
  if (course) lines.push(course);
  if (professor) lines.push(professor);

  const day = date.getDate();
  const month = language === 'es'
    ? ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
       'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][date.getMonth()]
    : ['January', 'February', 'March', 'April', 'May', 'June',
       'July', 'August', 'September', 'October', 'November', 'December'][date.getMonth()];
  const year = date.getFullYear();

  lines.push(`${day} de ${month} de ${year}`);

  return { type: 'titlePage', lines, meta: { ...meta, formattedDate: `${day} de ${month} de ${year}` } };
}
