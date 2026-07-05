/**
 * Actions & filters — the WordPress-style extension mechanism.
 *
 * Actions let plugins react to events:
 *     hooks.addAction('submission.created', async (submission) => { ... })
 *
 * Filters let plugins transform data as it flows through the system:
 *     hooks.addFilter('submission.beforeSave', async (values, form) => values)
 *
 * Every extension point in Voiceform (server, engine, destinations) goes
 * through this registry, so plugins can change behaviour without forking.
 */

type HookFn = (...args: any[]) => any;

interface Registered {
  fn: HookFn;
  priority: number;
  /** Who registered this handler — lets a plugin be unloaded at runtime. */
  owner?: string;
}

export class HookRegistry {
  private actions = new Map<string, Registered[]>();
  private filters = new Map<string, Registered[]>();

  addAction(name: string, fn: HookFn, priority = 10, owner?: string): void {
    this.add(this.actions, name, fn, priority, owner);
  }

  addFilter(name: string, fn: HookFn, priority = 10, owner?: string): void {
    this.add(this.filters, name, fn, priority, owner);
  }

  /** Remove every handler an owner registered — powers plugin disable. */
  removeOwner(owner: string): void {
    for (const map of [this.actions, this.filters]) {
      for (const [name, list] of map) {
        map.set(name, list.filter((r) => r.owner !== owner));
      }
    }
  }

  /** A view of this registry whose registrations are tagged with an owner. */
  scopedTo(owner: string): HookRegistry {
    const self = this;
    return {
      addAction: (name: string, fn: HookFn, priority = 10) => self.addAction(name, fn, priority, owner),
      addFilter: (name: string, fn: HookFn, priority = 10) => self.addFilter(name, fn, priority, owner),
      doAction: self.doAction.bind(self),
      applyFilters: self.applyFilters.bind(self),
      removeOwner: self.removeOwner.bind(self),
      scopedTo: self.scopedTo.bind(self),
    } as HookRegistry;
  }

  /** Run every handler registered for an action, in priority order. */
  async doAction(name: string, ...args: unknown[]): Promise<void> {
    for (const { fn } of this.actions.get(name) ?? []) {
      await fn(...args);
    }
  }

  /** Pipe a value through every filter registered for a name. */
  async applyFilters<T>(name: string, value: T, ...args: unknown[]): Promise<T> {
    let result = value;
    for (const { fn } of this.filters.get(name) ?? []) {
      result = await fn(result, ...args);
    }
    return result;
  }

  private add(map: Map<string, Registered[]>, name: string, fn: HookFn, priority: number, owner?: string) {
    const list = map.get(name) ?? [];
    list.push({ fn, priority, owner });
    list.sort((a, b) => a.priority - b.priority);
    map.set(name, list);
  }
}

/** The global registry used by the Voiceform server. Plugins receive it in register(). */
export const hooks = new HookRegistry();
