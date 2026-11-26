export function createCommands() {
  const registry = new Map();
  return {
    add(id, label, execute, available = () => true, icon) {
      if (registry.has(id)) throw new Error('Duplicate command: ' + id);
      registry.set(id, { id, label, execute, available, icon });
    },
    list() { return [...registry.values()]; },
    async run(id, ...args) {
      const command = registry.get(id);
      if (!command) throw new Error('Unknown command: ' + id);
      if (!command.available()) throw new Error(command.label + ' is unavailable.');
      return command.execute(...args);
    },
  };
}

export function createContext() {
  const listeners = new Set();
  const state = {
    activeModel: null, activeView: null, activePage: null, selection: null,
    hidden: new Set(), isolated: false, messages: [], revisions: {},
  };
  return {
    state,
    update(changes) {
      Object.assign(state, changes);
      for (const listener of listeners) listener(state);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
