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

import { createContext, useContext, useEffect, useState } from 'react';
import { useDashboardConfig } from '../context/DashboardConfigContext';
import { parsePlugin, type Plugin } from './definition';
import { reportPluginError } from './mount';

type PluginsState = {
  plugins: Plugin[];
  /** Plugins whose code is still on its way; null until the monitor has said which ones there are. */
  pending: string[] | null;
};

const PluginsContext = createContext<PluginsState>({ plugins: [], pending: null });

export function PluginsProvider({ children }: { children: React.ReactNode }) {
  const { apiBase, plugins: manifests } = useDashboardConfig();
  const [state, setState] = useState<PluginsState>({ plugins: [], pending: null });

  useEffect(() => {
    if (manifests === null) return undefined;
    let current = true;
    const loaded = new Map<string, Plugin | null>();
    const publish = () => {
      if (!current) return;
      setState({
        plugins: manifests.flatMap(({ name }) => loaded.get(name) ?? []),
        pending: manifests.map(({ name }) => name).filter((name) => !loaded.has(name)),
      });
    };
    publish();
    // Each on its own: a slow or broken plugin does not hold back the rest.
    for (const manifest of manifests) {
      const webUrl = `${apiBase}/api/plugins/${manifest.name}/web/`;
      const script = manifest.script ? import(/* @vite-ignore */ `${webUrl}index.js`) : Promise.resolve();
      script
        .then((module) => loaded.set(manifest.name, parsePlugin(manifest, module, webUrl)))
        .catch((error) => {
          reportPluginError(manifest.name, error);
          loaded.set(manifest.name, null);
        })
        .finally(publish);
    }
    return () => {
      current = false;
    };
  }, [apiBase, manifests]);

  return <PluginsContext.Provider value={state}>{children}</PluginsContext.Provider>;
}

export function usePlugins(): PluginsState {
  return useContext(PluginsContext);
}
