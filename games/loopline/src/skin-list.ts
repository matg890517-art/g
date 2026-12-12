import { levels, rewards, type Model } from './levels.ts';
import { highestUnlocked, type Progress } from './progress.ts';
import './skin-list.css';

const groups = [
  ['normal', 'Normal cars', 'sedan', 'Sedan'],
  ['delivery', 'Delivery trucks', 'delivery', 'Delivery truck'],
  ['heavy', 'Heavy trucks', 'truck', 'Heavy truck'],
] as const;

type SkinRole = typeof groups[number][0];
type Choice = { name: string; model: Model; value?: Model; lockedUntil?: number };

export function renderSkinList(root: HTMLElement, progress: Progress, preview: (model: Model) => string, save: () => void): void {
  root.replaceChildren();
  root.classList.add('skin-list');
  const cards: { role: SkinRole; choice: Choice; button: HTMLButtonElement; status: HTMLElement }[] = [];

  function sync() {
    for (const { role, choice, button, status } of cards) {
      const equipped = !button.disabled && progress.skins[role] === choice.value;
      button.setAttribute('aria-pressed', String(equipped));
      status.textContent = choice.lockedUntil ? `Clear level ${choice.lockedUntil}` : equipped ? 'Equipped' : 'Equip';
      button.setAttribute('aria-label', `${choice.name}, ${status.textContent}`);
    }
  }

  for (const [role, heading, model, name] of groups) {
    const group = document.createElement('section');
    group.className = 'skin-list-group';
    const title = document.createElement('h3');
    title.textContent = heading;
    group.append(title);

    const choices: Choice[] = [{ model, name }];
    if (role === 'normal') choices.push({ name: 'SUV', model: 'suv', value: 'suv', lockedUntil: highestUnlocked(progress) < 2 ? 1 : undefined });
    for (const [at, model, skinRole] of rewards) {
      if (skinRole === role) choices.push({
        model, value: model, name: levels[at - 1].reward || model,
        lockedUntil: progress.completed.includes(at) ? undefined : at,
      });
    }

    for (const choice of choices) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'skin-list-row';
      button.disabled = Boolean(choice.lockedUntil);
      const thumbnail = document.createElement('img');
      thumbnail.src = preview(choice.model);
      thumbnail.alt = '';
      thumbnail.decoding = 'async';
      thumbnail.width = 72;
      thumbnail.height = 45;
      const name = document.createElement('span');
      name.className = 'skin-list-name';
      name.textContent = choice.name;
      const status = document.createElement('span');
      status.className = 'skin-list-status';
      button.append(thumbnail, name, status);
      button.addEventListener('click', () => {
        if (choice.lockedUntil || progress.skins[role] === choice.value) return;
        if (choice.value) progress.skins[role] = choice.value;
        else delete progress.skins[role];
        save();
        sync();
      });
      cards.push({ role, choice, button, status });
      group.append(button);
    }
    root.append(group);
  }
  sync();
}
