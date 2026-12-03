#!/usr/bin/env node
/* Inlines the demo (HTML + CSS + data + engine + app) into one self-contained file: dist/demo.html */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const A = path.join(__dirname, '..', 'app');
const read = (f) => fs.readFileSync(path.join(A, f), 'utf8');
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');
let html = read('index.html')
  .replace('<link rel="stylesheet" href="styles.css">', () => `<style>\n${read('styles.css')}\n</style>`);
for (const src of ['i18n-fr.js', 'i18n.js', 'data/report.js', 'data/fixture.js', 'vendor/growth-os.bundle.js', 'app.js', 'shell.js']) html = html.replace(`<script src="${src}"></script>`, () => `<script>\n${safe(read(src))}\n</script>`);
fs.mkdirSync(path.join(__dirname, '..', 'dist'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'dist', 'demo.html'), html);
// GitHub Pages: site/index.html is the same standalone file
fs.mkdirSync(path.join(__dirname, '..', 'site'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'site', 'index.html'), html);
fs.writeFileSync(path.join(__dirname, '..', 'site', '.nojekyll'), '');
console.log(`dist/demo.html ${(html.length / 1024).toFixed(0)} KB`);
