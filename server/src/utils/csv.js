function escapeCell(value) {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Prevent CSV formula injection in Excel
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers, rows) {
  const headerLine = headers.map((h) => escapeCell(h.label ?? h.key ?? h)).join(',');
  const lines = rows.map((row) =>
    headers
      .map((h) => {
        const key = h.key ?? h;
        return escapeCell(typeof h.format === 'function' ? h.format(row) : row[key]);
      })
      .join(',')
  );
  return [headerLine, ...lines].join('\r\n');
}
