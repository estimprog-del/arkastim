#!/usr/bin/env node
/**
 * Post-build: genera dist/sw.js con la lista exacta de assets hasheados.
 * Se ejecuta después de `vite build` (ver package.json).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve('dist');
const BASE = '/arkastim/';
const TEMPLATE = path.resolve('scripts/sw-template.js');

if (!fs.existsSync(DIST)) {
  console.error('No existe dist/. Ejecuta vite build primero.');
  process.exit(1);
}

function walk(dir, prefix = '') {
  const entries = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) entries.push(...walk(full, rel));
    else entries.push({ rel, full });
  }
  return entries;
}

const allFiles = walk(DIST)
  .filter((file) => file.rel !== 'sw.js' && !file.rel.endsWith('.map'))
  .sort((a, b) => a.rel.localeCompare(b.rel));

const hash = crypto.createHash('sha256');
const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
hash.update(String(packageJson.version));
for (const file of allFiles) {
  hash.update(file.rel);
  hash.update(fs.readFileSync(file.full));
}
const version = hash.digest('hex').slice(0, 12);

const precache = [BASE, ...allFiles.map((file) => `${BASE}${file.rel}`)];
const template = fs.readFileSync(TEMPLATE, 'utf8');
const output = template
  .replace('__VERSION__', version)
  .replace('__PRECACHE__', JSON.stringify(precache, null, 2));

fs.writeFileSync(path.join(DIST, 'sw.js'), output);
console.log(`sw.js generado · ${allFiles.length} assets · versión ${version}`);
