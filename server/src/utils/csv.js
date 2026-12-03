'use strict';

/** Minimal CSV writer (Excel-friendly BOM, quotes, and protection against formula injection). */
function cell(value) {
  if (value === null || value === undefined) return '';
  let s = value instanceof Date ? value.toISOString() : String(value);
  // A cell starting with = + - @ can run as a formula in Excel; prefix it so it stays text.
  if (typeof value === 'string' && /^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** headers: [{ key, label }]   rows: array of plain objects */
function toCsv(headers, rows) {
  const lines = [headers.map((h) => cell(h.label)).join(',')];
  for (const row of rows) lines.push(headers.map((h) => cell(row[h.key])).join(','));
  return `﻿${lines.join('\r\n')}\r\n`;
}

module.exports = { toCsv };
