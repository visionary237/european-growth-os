/* CSV loaders for replay mode — typed by engine/schema.cjs. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { ENTITIES } = require('../engine/schema.cjs');

/** RFC-4180-style CSV parser (quotes, escaped quotes, newlines inside quotes). */
function parseCsv(text) {
  const rows = []; let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; } else field += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.length > 1 || r[0] !== '');
  return (body || []).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

function coerce(type, raw) {
  if (raw === '' || raw === undefined) return null;
  switch (type) {
    case 'integer': return /^-?\d+$/.test(raw) ? Number(raw) : raw;
    case 'number': return /^-?\d+(\.\d+)?(e-?\d+)?$/i.test(raw) ? Number(raw) : raw;
    case 'boolean': return raw === 'true' ? true : raw === 'false' ? false : raw;
    case 'string[]': if (raw.startsWith('[')) { try { return JSON.parse(raw); } catch { /* fall through */ } } return raw.split('|');
    case 'object': try { return JSON.parse(raw); } catch { return raw; }
    default: return raw;
  }
}

function typedRows(entity, rows) {
  const spec = ENTITIES[entity].fields;
  return rows.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) o[k] = spec[k] ? coerce(spec[k][0], v) : (v === '' ? null : v);
    return o;
  });
}

/** Read <dir>/<table>.csv for every entity. Missing optional files are reported, not invented. */
function readCsvDataset(dir) {
  const D = {}, missing = [];
  for (const [entity, spec] of Object.entries(ENTITIES)) {
    const f = path.join(dir, `${spec.table}.csv`);
    if (!fs.existsSync(f)) { missing.push(spec.table); D[entity] = []; continue; }
    D[entity] = typedRows(entity, parseCsv(fs.readFileSync(f, 'utf8')));
  }
  const metaFile = path.join(dir, 'meta.json');
  if (fs.existsSync(metaFile)) D.meta = JSON.parse(fs.readFileSync(metaFile, 'utf8'));
  return { D, missing };
}

module.exports = { parseCsv, coerce, typedRows, readCsvDataset };
