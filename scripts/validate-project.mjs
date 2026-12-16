import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const ignoredDirectories = new Set(['.git', 'node_modules', '.github']);
const localAssetExtensions = /\.(?:js|css|svg|png|jpe?g|webp|json|ico|woff2?|webmanifest)$/i;
const secretPatterns = [
  /SUPABASE_SERVICE_ROLE_KEY\s*[:=]\s*['"]?[^\s'"]{20,}/i,
  /service_role\s*[:=]\s*['"]?[^\s'"]{20,}/i,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /sb_secret_[A-Za-z0-9_-]{20,}/
];

function addError(message) {
  errors.push(message);
}

function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) walk(fullPath, files);
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

const allFiles = walk(root);
const htmlFiles = allFiles.filter(file => file.endsWith('.html'));

if (!htmlFiles.some(file => path.relative(root, file) === 'index.html')) {
  addError('Missing public entry page: index.html');
}

for (const fullPath of htmlFiles) {
  const relativeHtml = path.relative(root, fullPath);
  const html = fs.readFileSync(fullPath, 'utf8');
  const attributes = /(?:src|href|poster)\s*=\s*["']([^"'#]+)["']/gi;
  let match;

  while ((match = attributes.exec(html))) {
    const raw = match[1].trim();
    if (/^(?:https?:|data:|mailto:|tel:|javascript:|#|blob:)/i.test(raw)) continue;

    let clean;
    try {
      clean = decodeURIComponent(raw.split(/[?#]/, 1)[0]);
    } catch {
      addError(`Invalid URL encoding in ${relativeHtml}: ${raw}`);
      continue;
    }
    if (!clean || !localAssetExtensions.test(clean)) continue;

    const target = clean.startsWith('/')
      ? path.join(root, clean.slice(1))
      : path.resolve(root, path.dirname(relativeHtml), clean);

    if (!target.startsWith(root + path.sep) && target !== root) {
      addError(`Local reference escapes repository in ${relativeHtml}: ${raw}`);
    } else if (!fs.existsSync(target)) {
      addError(`Broken local reference in ${relativeHtml}: ${raw}`);
    }
  }
}

for (const fullPath of allFiles.filter(file => file.endsWith('.js'))) {
  const result = spawnSync(process.execPath, ['--check', fullPath], { encoding: 'utf8' });
  if (result.status !== 0) {
    addError(`JavaScript syntax error: ${path.relative(root, fullPath)}\n${result.stderr || result.stdout}`);
  }
}

const scanExtensions = /\.(?:js|html|json|css|sql|yml|yaml|mjs|md)$/i;
for (const fullPath of allFiles.filter(file => scanExtensions.test(file))) {
  const source = fs.readFileSync(fullPath, 'utf8');
  for (const pattern of secretPatterns) {
    if (pattern.test(source)) {
      addError(`Possible secret detected in ${path.relative(root, fullPath)} (pattern: ${pattern})`);
    }
  }
}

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
  console.log(`Validation passed: ${htmlFiles.length} HTML pages, JavaScript syntax, local assets, secret patterns, and migration versions.`);
}
