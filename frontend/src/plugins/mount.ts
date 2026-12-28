/*
 * ADN Monitor - Dashboard and backend for ADN Systems.
 * Copyright (C) 2026  Rodrigo Pérez, CE5RPY <ce5rpy@qmd.cl>
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import { subscribeGroup, type WsGroup } from '../hooks/useWebSocket';
import type { Mount, PluginContext } from './definition';

export function reportPluginError(plugin: string, error: unknown): void {
  console.error(`[plugin ${plugin}]`, error);
}

/**
 * Runs a plugin's mount function; whatever it throws, now or later, stays inside the plugin.
 * Returns what undoes it: the plugin's own cleanup, plus any live data it forgot to release.
 */
export function mountPlugin(
  mount: Mount,
  element: HTMLElement,
  context: Omit<PluginContext, 'subscribe'>,
  onFailure: () => void,
): () => void {
  let disposed = false;
  let cleanup: unknown;
  const releases = new Set<() => void>();

  const guarded = (action: () => void) => {
    try {
      action();
    } catch (error) {
      reportPluginError(context.plugin, error);
    }
  };
  const releaseAll = () => {
    for (const release of releases) release();
    releases.clear();
  };
  const runCleanup = () => {
    if (typeof cleanup === 'function') guarded(cleanup as () => void);
  };
  const fail = (error: unknown) => {
    reportPluginError(context.plugin, error);
    releaseAll();
    if (!disposed) onFailure();
  };

  const subscribe = (group: WsGroup, onData: (data: unknown) => void) => {
    // An asynchronous mount can get here after its page was closed.
    if (disposed) return () => {};
    const unsubscribe = subscribeGroup(group, (data) => guarded(() => onData(data)));
    const release = () => {
      releases.delete(release);
      unsubscribe();
    };
    releases.add(release);
    return release;
  };

  try {
    const result = mount(element, { ...context, subscribe });
    if (result instanceof Promise) {
      result.then((value) => {
        cleanup = value;
        if (disposed) runCleanup();
      }, fail);
    } else {
      cleanup = result;
    }
  } catch (error) {
    fail(error);
  }

  return () => {
    if (disposed) return;
    disposed = true;
    runCleanup();
    releaseAll();
  };
}
