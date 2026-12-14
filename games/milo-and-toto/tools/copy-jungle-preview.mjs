import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
const output = 'dist-pages/jungle-preview';
mkdirSync(output, { recursive: true });
for (const name of readdirSync('jungle-preview')) {
  if (name === 'tests' || name === 'README.md') continue;
  cpSync(join('jungle-preview', name), join(output, name), { recursive: true });
}
console.log('Published the standalone jungle preview in the GitHub Pages build.');
