import { Box, CodeXml, Command, Ellipsis, FileText, FolderTree, Layers3, Maximize, Minimize, PanelRight, Plus, ScanLine, SlidersHorizontal, Terminal, X } from 'lucide';
import { el, icon, iconButton } from '../dom.js';
import { showMenu } from '../context-menu.js';
import {
  PANEL_IDS, defaultLayout, isValidLayout, findStack, stackContaining,
  movePanel, allStacks, revealPanel, closePanel, reorderTab,
} from "./layout-core.js";
import { zoneAt, gapInsertion } from "./dock-target.js";

export const PANEL_LABELS = {
  project: "Project Explorer", objects: "Object Explorer", viewer: "Model Editor", inspector: "Inspector",
  editor: "Text Editor", model: "Parametric Models", view: "View Editor", page: "Page Editor",
  console: "Console", commands: "Commands",
};
export const PANEL_ICONS = {
  project: FolderTree, objects: Layers3, viewer: Box, inspector: PanelRight, editor: CodeXml,
  model: SlidersHorizontal, view: ScanLine, page: FileText, console: Terminal, commands: Command,
};
const STORAGE_KEY = 'archbook:layout-v1';
const editable = target => target?.closest?.("input, textarea, select, [contenteditable='true'], .cm-editor");

export function createWorkspace(host, panels, onFocus, onOpen) {
  let layout;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const candidate = saved === null ? undefined : JSON.parse(saved);
    layout = isValidLayout(candidate) ? candidate : defaultLayout();
  }
  catch { layout = defaultLayout(); }
  let focusedId = stackContaining(layout, "viewer")?.id || allStacks(layout)[0]?.id;
  let maximizedId = null;
  let draggingPanel = null;
  let highlighted = null;

  function clearHighlight() {
    if (!highlighted) return;
    highlighted.classList.remove("drop-target");
    highlighted.removeAttribute("data-drop-zone");
    highlighted = null;
  }
  function highlight(node, zone) {
    if (highlighted === node && node.dataset.dropZone === zone) return;
    if (highlighted !== node) clearHighlight();
    highlighted = node;
    node.classList.add("drop-target");
    node.dataset.dropZone = zone;
  }
  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(layout)); } catch {}
  }
  function focus(id) {
    const stack = findStack(layout, id);
    if (!stack && layout) return;
    focusedId = id;
    host.querySelectorAll(".dock-stack").forEach(node => {
      node.classList.toggle("focused", node.dataset.stack === focusedId);
    });
    onFocus(stack);
  }
  function renderNode(node) {
    if (node.kind === "split") {
      const wrap = el("div", "dock-split " + (node.axis === "x" ? "horizontal" : "vertical"));
      const a = renderNode(node.a);
      const b = renderNode(node.b);
      a.style.flex = "0 0 calc(" + (node.ratio * 100) + "% - 3px)";
      b.style.flex = "1 1 0%";
      const grip = el("div", "split-grip");
      grip.setAttribute("role", "separator");
      grip.setAttribute("aria-orientation", node.axis === "x" ? "vertical" : "horizontal");
      grip.setAttribute("title", "Drag to resize, or drop a panel to insert in this gap");
      grip.addEventListener("dragover", event => {
        if (!draggingPanel) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "move";
        highlight(grip, "gap");
      });
      grip.addEventListener("drop", event => {
        if (!draggingPanel) return;
        event.preventDefault();
        event.stopPropagation();
        const moved = draggingPanel;
        const { targetId, zone } = gapInsertion(node, moved);
        draggingPanel = null;
        clearHighlight();
        document.body.classList.remove("dragging-panel");
        dock(moved, targetId, zone);
      });
      grip.addEventListener("pointerdown", event => {
        event.preventDefault();
        grip.setPointerCapture(event.pointerId);
        const box = wrap.getBoundingClientRect();
        const update = e => {
          const raw = node.axis === "x" ? (e.clientX - box.left) / box.width : (e.clientY - box.top) / box.height;
          node.ratio = Math.max(0.12, Math.min(0.88, raw));
          a.style.flexBasis = "calc(" + (node.ratio * 100) + "% - 3px)";
        };
        const stop = () => {
          grip.removeEventListener("pointermove", update);
          grip.removeEventListener("pointerup", stop);
          grip.removeEventListener("pointercancel", stop);
          persist();
        };
        grip.addEventListener("pointermove", update);
        grip.addEventListener("pointerup", stop);
        grip.addEventListener("pointercancel", stop);
      });
      wrap.append(a, grip, b);
      return wrap;
    }
    const root = el("section", "dock-stack");
    root.dataset.stack = node.id;
    root.setAttribute("aria-label", "Panel group");
    root.addEventListener("pointerdown", () => focus(node.id));
    root.addEventListener("focusin", () => focus(node.id));
    const header = el("div", "dock-head");
    header.tabIndex = -1;
    const tabs = el("div", "dock-tabs");
    tabs.setAttribute("role", "tablist");
    for (const [index, panel] of node.tabs.entries()) {
      const tab = el('div', 'dock-tab-item');
      tab.setAttribute('role', 'presentation');
      const button = el('button', 'dock-tab' + (node.active === panel ? ' active' : ''));
      button.append(icon(PANEL_ICONS[panel]), el('span', 'dock-tab-label', PANEL_LABELS[panel]));
      button.type = "button";
      button.draggable = true;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-selected", String(node.active === panel));
      button.title = PANEL_LABELS[panel] + " · Drag to move";
      button.addEventListener("click", () => {
        updateTab(node.id, panel);
        button.focus({ preventScroll: true });
      });
      button.addEventListener("dragstart", event => {
        draggingPanel = panel;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", panel);
        document.body.classList.add("dragging-panel");
      });
      button.addEventListener("dragend", () => {
        draggingPanel = null;
        clearHighlight();
        document.body.classList.remove("dragging-panel");
      });
      button.addEventListener('keydown', (event) => {
        if (event.key === 'Delete') {
          event.preventDefault();
          closeTab(panel, node.id);
        } else if (event.altKey && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault();
          reorder(panel, node.id, event.key === 'ArrowLeft' ? Math.max(0, index - 1) : index + 2, true);
        }
      });
      const close = iconButton(X, 'Close ' + PANEL_LABELS[panel], () => closeTab(panel, node.id), 'dock-tab-close');
      close.tabIndex = -1;
      tab.append(button, close);
      tabs.append(tab);
    }
    header.addEventListener('dblclick', (event) => {
      if (event.target.closest('button')) return;
      focus(node.id);
      toggleMaximize();
    });
    const menu = iconButton(Ellipsis, 'Panel group actions', (event) => {
      const trigger = event.currentTarget;
      const maximized = maximizedId === node.id;
      focus(node.id);
      showMenu(trigger, [
        { label: maximized ? 'Restore' : 'Maximise', glyph: maximized ? Minimize : Maximize, action: () => { toggleMaximize(); trigger.focus(); } },
        { label: 'Open Panel', glyph: Plus, action: () => onOpen(node.id) },
        { label: 'Close Group', glyph: X, action: () => {
          for (const panel of node.tabs) layout = closePanel(layout, panel);
          persist(); render();
          host.querySelector('.dock-stack.focused .dock-tab.active')?.focus();
        } },
      ]);
    }, 'dock-group-action');
    menu.setAttribute('aria-haspopup', 'menu');
    header.append(tabs, menu);

    const content = el("div", "dock-content");
    content.append(panels[node.active]);
    const accept = event => {
      if (!draggingPanel) return null;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "move";
      if (tabs.contains(event.target)) {
        const items = [...tabs.children];
        const index = items.findIndex((item) => {
          const bounds = item.getBoundingClientRect();
          return event.clientX < bounds.left + bounds.width / 2;
        });
        const insertion = index < 0 ? items.length : index;
        highlight(items[insertion] ?? items.at(-1), index < 0 ? 'after' : 'before');
        return { insertion };
      }
      const zone = zoneAt(root.getBoundingClientRect(), event.clientX, event.clientY);
      highlight(root, zone);
      return { zone };
    };
    root.addEventListener("dragover", accept, true);
    root.addEventListener("drop", event => {
      if (!draggingPanel) return;
      const { zone, insertion } = accept(event);
      const moved = draggingPanel;
      draggingPanel = null;
      clearHighlight();
      document.body.classList.remove("dragging-panel");
      if (insertion === undefined) dock(moved, node.id, zone);
      else reorder(moved, node.id, insertion);
    }, true);
    root.append(header, content);
    return root;
  }
  function render() {
    clearHighlight();
    if (maximizedId && !findStack(layout, maximizedId)) maximizedId = null;
    if (!findStack(layout, focusedId)) focusedId = allStacks(layout)[0]?.id;
    host.replaceChildren(layout ? renderNode(layout) : el("div", "empty-dock", "Open a panel from Commands"));
    syncPresentation();
    focus(maximizedId || focusedId);
  }
  function dock(panel, stackId, zone) {
    const before = layout;
    layout = movePanel(layout, panel, stackId, zone);
    if (before !== layout) {
      focusedId = stackContaining(layout, panel)?.id || focusedId;
      if (maximizedId) maximizedId = null;
      persist(); render();
    }
  }
  function reorder(panel, stackId, index, keyboard = false) {
    const before = layout;
    layout = reorderTab(layout, panel, stackId, index);
    if (before === layout) return;
    focusedId = stackId;
    persist(); render();
    if (keyboard) host.querySelectorAll('.dock-stack.focused .dock-tab')[findStack(layout, stackId).tabs.indexOf(panel)]?.focus();
  }
  function syncPresentation() {
    host.classList.toggle("is-maximized", Boolean(maximizedId));
    for (const root of host.querySelectorAll(".dock-stack")) {
      const isMax = maximizedId === root.dataset.stack;
      root.classList.toggle("maximized", isMax);
      root.inert = Boolean(maximizedId && !isMax);
    }
    document.dispatchEvent(new Event("workspace:presentation"));
  }
  function updateTab(id, panel) {
    const stack = findStack(layout, id);
    if (!stack || !stack.tabs.includes(panel)) return;
    if (stack.active !== panel) {
      stack.active = panel;
      const root = [...host.querySelectorAll(".dock-stack")].find(n => n.dataset.stack === id);
      if (root) {
        root.querySelector(".dock-content").replaceChildren(panels[panel]);
        [...root.querySelectorAll(".dock-tab")].forEach((tab, i) => {
          const active = stack.tabs[i] === panel;
          tab.classList.toggle("active", active);
          tab.setAttribute("aria-selected", String(active));
        });
      }
      persist();
      document.dispatchEvent(new Event("workspace:presentation"));
    }
    focus(id);
  }
  function toggleMaximize() {
    maximizedId = maximizedId === focusedId ? null : focusedId;
    syncPresentation();
  }
  function activate(panel, stackId = focusedId) {
    const target = stackContaining(layout, panel);
    if (!target) {
      layout = revealPanel(layout, panel, stackId);
      focusedId = stackContaining(layout, panel)?.id;
      persist(); render();
    } else {
      if (maximizedId && maximizedId !== target.id) {
        maximizedId = null;
        syncPresentation();
      }
      updateTab(target.id, panel);
    }
    if (!host.querySelector('.dock-stack.focused .dock-content')?.contains(document.activeElement)) {
      host.querySelector('.dock-stack.focused .dock-tab.active')?.focus({ preventScroll: true });
    }
  }
  function remove(panel) {
    layout = closePanel(layout, panel);
    persist(); render();
  }
  function closeTab(panel, stackId) {
    remove(panel);
    const root = [...host.querySelectorAll('.dock-stack')].find((node) => node.dataset.stack === stackId)
      ?? host.querySelector('.dock-stack.focused');
    root?.querySelector('.dock-tab.active')?.focus({ preventScroll: true });
  }
  function reset() {
    layout = defaultLayout();
    focusedId = "s1"; maximizedId = null;
    persist(); render();
  }
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if (document.querySelector("dialog[open], .context-menu:popover-open") || editable(event.target) || event.isComposing) return;
    if (["ArrowLeft", "ArrowRight"].includes(event.key) && event.target.closest?.(".dock-tab")) {
      const stack = findStack(layout, focusedId);
      if (stack && stack.tabs.length > 1) {
        event.preventDefault();
        const next = (stack.tabs.indexOf(stack.active) + (event.key === "ArrowLeft" ? -1 : 1) + stack.tabs.length) % stack.tabs.length;
        updateTab(focusedId, stack.tabs[next]);
        host.querySelector(".dock-stack.focused .dock-tab.active")?.focus({ preventScroll: true });
      }
    } else if (event.code === "Space" && !event.repeat &&
               (!event.target.closest?.("button, a") || event.target.closest?.(".dock-tab"))) {
      event.preventDefault();
      toggleMaximize();
    } else if (event.key === "Escape" && maximizedId) {
      event.preventDefault();
      maximizedId = null; syncPresentation();
    }
  });
  host.addEventListener("dragleave", event => {
    if (!host.contains(event.relatedTarget)) clearHighlight();
  });
  render();
  return {
    reset, activate, dock, toggleMaximize, remove,
    get focusedPanel() { return findStack(layout, focusedId)?.active; },
    get focusedGroup() { return focusedId; },
    get layout() { return structuredClone(layout); },
    get maximizeId() { return maximizedId; },
    listPanels: () => [...PANEL_IDS],
  };
}
