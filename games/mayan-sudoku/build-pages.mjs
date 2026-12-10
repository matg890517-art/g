import { cpSync, mkdirSync, rmSync } from 'node:fs';

const destination = new URL('./dist-pages/', import.meta.url);
rmSync(destination, { recursive: true, force: true });
mkdirSync(destination, { recursive: true });
for (const item of ['index.html', 'style.css', 'game.js', 'assets']) {
  cpSync(new URL(item, import.meta.url), new URL(item, destination), { recursive: true });
}
