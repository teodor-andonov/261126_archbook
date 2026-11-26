import { button, el, icon } from './dom.js';

let openMenu;

export function showMenu(trigger, entries, point) {
  if (openMenu?.matches(':popover-open')) openMenu.hidePopover();
  const menu = el('div', 'context-menu');
  menu.popover = 'auto';
  menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', trigger.getAttribute('aria-label') || 'Actions');
  const items = entries.map(({ label, glyph, action, disabled }) => {
    const item = button(label, () => {
      menu.hidePopover();
      action();
    }, 'menu-item');
    if (glyph) item.prepend(icon(glyph));
    item.setAttribute('role', 'menuitem');
    item.disabled = Boolean(disabled);
    item.tabIndex = -1;
    return item;
  });
  menu.append(...items);
  (trigger.closest('dialog') ?? document.body).append(menu);
  openMenu = menu;
  let restoreFocus = false;
  menu.addEventListener('toggle', (event) => {
    if (event.newState !== 'closed') return;
    if (openMenu === menu) openMenu = undefined;
    menu.remove();
    if (restoreFocus) trigger.focus({ preventScroll: true });
  });
  const focusable = items.filter((item) => !item.disabled);
  menu.addEventListener('keydown', (event) => {
    const index = focusable.indexOf(document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      restoreFocus = true;
      menu.hidePopover();
      return;
    }
    if (!focusable.length) return;
    const target = {
      ArrowDown: (index + 1) % focusable.length,
      ArrowUp: index <= 0 ? focusable.length - 1 : index - 1,
      Home: 0, End: focusable.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    focusable[target].focus();
  });
  menu.showPopover();
  const anchor = trigger.getBoundingClientRect();
  const x = point?.x ?? anchor.left;
  const y = point?.y ?? anchor.bottom + 3;
  menu.style.left = Math.max(4, Math.min(x, innerWidth - menu.offsetWidth - 4)) + 'px';
  menu.style.top = Math.max(4, Math.min(y, innerHeight - menu.offsetHeight - 4)) + 'px';
  (focusable[0] ?? menu).focus({ preventScroll: true });
}
