/** Escape one CSV cell. Leading formula characters are neutralised so spreadsheets treat them as text. */
export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  let text = String(value)
  if (typeof value !== 'number' && /^([=+\-@\t\r]|\s+[=+\-@])/.test(text)) text = `'${text}`
  return /[",\r\n]|^\s|\s$/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n'
}

export function csvResponse(filename: string, csv: string): Response {
  const date = new Date().toISOString().slice(0, 10)
  return new Response(`\uFEFF${csv}`, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}-${date}.csv"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
