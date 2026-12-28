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

import type { WsGroup } from '../hooks/useWebSocket';
import { isRecord, withContent } from './content';

/** Contract with the plugins, documented in plugins/README.md: a breaking change needs a new version. */
export const PLUGIN_API_VERSION = 1;

/** `all` stays in place while the visitor moves between pages. */
export type PanelArea = 'all' | 'dashboard' | 'systems' | 'openbridge' | 'toptg' | 'lastheard';
export type PanelSlot = `${PanelArea}.${'top' | 'bottom'}`;
const PANEL_AREAS: PanelArea[] = ['all', 'dashboard', 'systems', 'openbridge', 'toptg', 'lastheard'];
export const PANEL_SLOTS = PANEL_AREAS.flatMap((area): PanelSlot[] => [`${area}.top`, `${area}.bottom`]);

/** As listed by GET /api/config/dashboard. */
export type PluginManifest = {
  name: string;
  config: Record<string, unknown>;
  /** Declared in config.yaml, to show HTML or another site without writing JavaScript. */
  pages: unknown[];
  panels: unknown[];
  /** Whether it has a web/index.js. */
  script: boolean;
};

export type PluginContext = {
  plugin: string;
  config: Record<string, unknown>;
  language: string;
  darkMode: boolean;
  /** Live data of the dashboard's own WebSocket; starts with the last value received. */
  subscribe: (group: WsGroup, onData: (data: unknown) => void) => () => void;
  navigate: (path: string) => void;
};

export type Mount = (element: HTMLElement, context: PluginContext) => unknown;
/** One text, or one per language code. */
export type LocalizedText = string | Record<string, string>;
type View = {
  mount: Mount;
  /** Looks the same in any language and theme: changing them does not draw it again. */
  fixed?: boolean;
};
export type PluginPage = View & { id: string; title: LocalizedText };
export type PluginPanel = View & { slot: PanelSlot };
export type Plugin = Pick<PluginManifest, 'name' | 'config'> & { pages: PluginPage[]; panels: PluginPanel[] };

function isLocalizedText(value: unknown): value is LocalizedText {
  if (typeof value === 'string') return value !== '';
  if (!isRecord(value)) return false;
  const texts = Object.values(value);
  return texts.length > 0 && texts.every((text) => typeof text === 'string');
}

function parseList<T>(raw: unknown, name: string): T[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new Error(`"${name}" must be a list`);
  return raw as T[];
}

/** Joins what config.yaml declares and what index.js exports (undefined without one); throws saying what is wrong, for its author. */
export function parsePlugin({ name, config, ...declared }: PluginManifest, module: unknown, webUrl: string): Plugin {
  const exported = isRecord(module) ? module : {};
  if (declared.script && exported.apiVersion !== PLUGIN_API_VERSION) {
    throw new Error(`apiVersion is ${String(exported.apiVersion)}, this monitor supports ${PLUGIN_API_VERSION}`);
  }
  const pages = [
    ...declared.pages.map((page) => withContent(page, webUrl) as PluginPage),
    ...parseList<PluginPage>(exported.pages, 'pages'),
  ];
  const ids = new Set<string>();
  for (const page of pages) {
    if (!isRecord(page) || typeof page.id !== 'string' || !/^[a-z0-9][a-z0-9_-]*$/.test(page.id)) {
      throw new Error('every page needs an "id" of lower case letters, digits, "-" or "_"');
    }
    if (ids.has(page.id)) throw new Error(`page "${page.id}" is repeated`);
    ids.add(page.id);
    if (!isLocalizedText(page.title)) throw new Error(`page "${page.id}" needs a "title"`);
    if (typeof page.mount !== 'function') throw new Error(`page "${page.id}" needs a "mount" function`);
  }
  const panels = [
    ...declared.panels.map((panel) => withContent(panel, webUrl) as PluginPanel),
    ...parseList<PluginPanel>(exported.panels, 'panels'),
  ];
  for (const panel of panels) {
    if (!isRecord(panel) || !PANEL_SLOTS.includes(panel.slot)) {
      throw new Error(`every panel needs a "slot": ${PANEL_SLOTS.join(', ')}`);
    }
    if (typeof panel.mount !== 'function') throw new Error(`panel "${panel.slot}" needs a "mount" function`);
  }
  if (pages.length + panels.length === 0) throw new Error('it has no pages and no panels');
  return { name, config, pages, panels };
}

export function localize(text: LocalizedText, language: string): string {
  if (typeof text === 'string') return text;
  return text[language] ?? text.en ?? Object.values(text)[0];
}

export function pagePath(plugin: string, page: string): string {
  return `/plugins/${plugin}/${page}`;
}
