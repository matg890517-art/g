import type { HelpPage } from './help.ts';
import logo from './art/loopline-logo.webp';
import './help-deck.css';

const images = import.meta.glob<string>('./art/help-deck/*.webp', {
  eager: true, query: '?url', import: 'default',
});

function picture(asset: string, className: string, alt = '') {
  const img = document.createElement('img');
  img.src = images[`./art/help-deck/${asset}.webp`];
  img.className = className;
  img.alt = alt;
  return img;
}

export function renderHelpCard(root: HTMLElement, page: HelpPage) {
  const [top, fill, edge, ink] = page.palette;
  for (const [key, value] of Object.entries({ top, fill, edge, ink })) root.style.setProperty(`--card-${key}`, value);
  const brand = document.createElement('img');
  brand.src = logo;
  brand.alt = 'LOOPLINE';
  brand.className = 'deck-logo';
  const title = document.createElement('h3');
  title.className = 'deck-title';
  title.append(picture(`i-${page.key}`, 'deck-icon'), page.title);
  const rule = document.createElement('p');
  rule.className = 'deck-rule';
  rule.textContent = page.rule;
  const scene = document.createElement('figure');
  scene.className = 'deck-scene';
  scene.setAttribute('role', 'img');
  scene.setAttribute('aria-label', page.scene);
  scene.append(picture('shared-road', 'deck-road'), picture('exit-sign', page.key === 'exit' ? 'deck-exit blue' : 'deck-exit'));
  for (const part of page.parts) {
    if (part.kind === 'impact') {
      scene.append(picture(part.asset, 'deck-impact'));
      continue;
    }
    const item = part.kind === 'vehicle' ? picture(part.asset, 'deck-car') : document.createElement('span');
    item.style.setProperty('--x', `${part.x}%`);
    item.style.setProperty('--y', `${part.y}%`);
    item.style.setProperty('--tilt', `${part.tilt}deg`);
    if (part.kind === 'vehicle') {
      item.style.setProperty('--w', `${part.width}%`);
      item.style.setProperty('--flip', part.flip ? '-1' : '1');
    } else {
      item.className = `deck-cue ${part.kind}`;
      item.textContent = part.text;
    }
    scene.append(item);
  }
  const voice = document.createElement('p');
  voice.className = 'deck-voice';
  voice.textContent = `“${page.voice}”`;
  root.replaceChildren(brand, title, rule, scene, voice);
}
