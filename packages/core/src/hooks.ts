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
}

export class HookRegistry {
  private actions = new Map<string, Registered[]>();
  private filters = new Map<string, Registered[]>();

  addAction(name: string, fn: HookFn, priority = 10): void {
    this.add(this.actions, name, fn, priority);
  }

  addFilter(name: string, fn: HookFn, priority = 10): void {
    this.add(this.filters, name, fn, priority);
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

  private add(map: Map<string, Registered[]>, name: string, fn: HookFn, priority: number) {
    const list = map.get(name) ?? [];
    list.push({ fn, priority });
    list.sort((a, b) => a.priority - b.priority);
    map.set(name, list);
  }
}

/** The global registry used by the Voiceform server. Plugins receive it in register(). */
export const hooks = new HookRegistry();
