import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const htmlFiles = ['index.html', 'admin/index.html'];

function addError(message) {
  errors.push(message);
}

for (const htmlFile of htmlFiles) {
  const fullPath = path.join(root, htmlFile);
  if (!fs.existsSync(fullPath)) {
    addError(`Missing page: ${htmlFile}`);
    continue;
  }

  const html = fs.readFileSync(fullPath, 'utf8');
  const attributes = /(?:src|href)\s*=\s*["']([^"'#]+)["']/gi;
  let match;

  while ((match = attributes.exec(html))) {
    const raw = match[1].trim();
    if (/^(?:https?:|data:|mailto:|tel:|javascript:|#)/i.test(raw)) continue;

    const clean = decodeURIComponent(raw.split(/[?#]/, 1)[0]);
    const target = clean.startsWith('/')
      ? path.join(root, clean.slice(1))
      : path.resolve(root, path.dirname(htmlFile), clean);

    if (!/\.(?:js|css|svg|png|jpe?g|webp|json|ico|woff2?)$/i.test(target)) continue;
    if (!fs.existsSync(target)) addError(`Broken local reference in ${htmlFile}: ${raw}`);
  }
}

function walk(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules') continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(fullPath);
    else if (entry.isFile() && entry.name.endsWith('.js')) {
      const result = spawnSync(process.execPath, ['--check', fullPath], { encoding: 'utf8' });
      if (result.status !== 0) {
        addError(`JavaScript syntax error: ${path.relative(root, fullPath)}\n${result.stderr || result.stdout}`);
      }
    }
  }
}

walk(root);

const migrationDir = path.join(root, 'supabase', 'migrations');
if (fs.existsSync(migrationDir)) {
  const versions = new Map();
  for (const name of fs.readdirSync(migrationDir).filter(name => name.endsWith('.sql'))) {
    const version = name.match(/^(\d{14})_/);
    if (!version) {
      addError(`Migration filename has no 14-digit version: ${name}`);
      continue;
    }
    const previous = versions.get(version[1]);
    if (previous) addError(`Duplicate migration version ${version[1]}: ${previous} and ${name}`);
    else versions.set(version[1], name);
  }
} else {
  addError('Missing supabase/migrations directory');
}

if (errors.length) {
  console.error(errors.join('\n\n'));
  process.exitCode = 1;
} else {
  console.log('Validation passed: local HTML references, JavaScript syntax, and migration versions.');
}
