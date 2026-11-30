import { Save } from 'lucide';
import { el, iconButton } from './dom.js';

export function panelSave(app, target) {
  const button = iconButton(Save, 'Save', () => app.commitDraft(target()));
  button.dataset.panelSave = '';
  button.disabled = true;
  const status = el('span', 'save-status muted');
  status.setAttribute('role', 'status');
  return {
    button, status,
    update() {
      const entry = target();
      button.disabled = !app.saves.canSave(entry);
      const text = entry && app.saves.status(entry);
      const next = text && text !== 'Saved' ? text : '';
      if (status.textContent !== next) status.textContent = next;
      status.hidden = !next;
    },
  };
}
