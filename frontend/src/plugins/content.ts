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

import type { Mount } from './definition';

const DEFAULT_HEIGHT = 400;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isWebAddress(text: string): boolean {
  try {
    return /^https?:$/.test(new URL(text).protocol);
  } catch {
    return false;
  }
}

function mountHtml(url: string): Mount {
  return async (element) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    element.style.marginBottom = '16px';
    // Unlike innerHTML, a fragment runs its scripts: the widgets other sites offer to paste need them.
    element.append(document.createRange().createContextualFragment(await response.text()));
  };
}

function mountEmbed(url: string, height: number): Mount {
  return (element) => {
    const frame = document.createElement('iframe');
    frame.src = url;
    frame.title = new URL(url).hostname;
    frame.allow = 'autoplay; fullscreen';
    frame.style.cssText = `display: block; width: 100%; height: ${height}px; border: 0; border-radius: 12px; margin-bottom: 16px`;
    element.append(frame);
  };
}

/** Turns a page or panel declared in config.yaml with "html" or "embed" into one with a mount function. */
export function withContent(declared: unknown, webUrl: string): Record<string, unknown> {
  if (!isRecord(declared)) throw new Error('every page and panel in config.yaml must be a mapping');
  const { html, embed, height = DEFAULT_HEIGHT, ...view } = declared;
  if ((html === undefined) === (embed === undefined)) {
    throw new Error('every page and panel in config.yaml needs either "html" or "embed"');
  }
  if (html !== undefined) {
    if (typeof html !== 'string') throw new Error('"html" must be the name of a file in web/');
    return { ...view, mount: mountHtml(webUrl + encodeURI(html)), fixed: true };
  }
  if (typeof embed !== 'string' || !isWebAddress(embed)) {
    throw new Error('"embed" must be an address that starts with https://');
  }
  if (typeof height !== 'number') throw new Error('"height" must be a number of pixels');
  return { ...view, mount: mountEmbed(embed, height), fixed: true };
}
