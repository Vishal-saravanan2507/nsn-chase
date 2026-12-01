import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const isLint = process.argv.includes('--lint');

const jsDirs = ['js', 'scripts', 'tests'];
const jsFiles = [];

for (const dir of jsDirs) {
  const fullDir = path.join(ROOT, dir);
  if (!fs.existsSync(fullDir)) continue;
  for (const entry of fs.readdirSync(fullDir)) {
    if (entry.endsWith('.js')) {
      jsFiles.push(path.join(fullDir, entry));
    }
  }
}

for (const file of jsFiles) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

if (!isLint && fs.existsSync(path.join(ROOT, 'tests/fairness.test.js'))) {
  execFileSync(process.execPath, [path.join(ROOT, 'tests/fairness.test.js')], {
    stdio: 'inherit',
  });
}

console.log(
  `Verified ${jsFiles.length} JavaScript files${isLint ? ' (lint)' : ' and fairness suite'}.`
);
