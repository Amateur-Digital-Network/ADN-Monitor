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

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PluginContext } from './definition';

class FakeSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static last: FakeSocket;
  readyState = FakeSocket.CONNECTING;
  onmessage?: (event: { data: string }) => void;
  constructor() {
    FakeSocket.last = this;
  }
  send() {}
  close() {}
}
vi.stubGlobal('WebSocket', FakeSocket);
vi.stubGlobal('window', { location: { protocol: 'http:', host: 'dash.test' } });

const { subscribeGroup } = await import('../hooks/useWebSocket');
const { localize, parsePlugin } = await import('./definition');
const { mountPlugin } = await import('./mount');

const manifest = { name: 'demo', config: { a: 1 }, pages: [], panels: [], script: true };
const webUrl = '/api/plugins/demo/web/';
const context = { plugin: 'demo', config: {}, language: 'en', darkMode: true, navigate: () => {} };
const element = {} as HTMLElement;
const mount = () => {};

async function receive(message: string) {
  FakeSocket.last.onmessage?.({ data: message });
  await new Promise((resolve) => setTimeout(resolve));
}

const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
beforeEach(() => {
  errors.mockClear();
});

describe('parsePlugin', () => {
  it('keeps the pages and panels of a valid plugin', () => {
    const page = { id: 'one', title: 'One', mount };
    const panel = { slot: 'dashboard.top', mount };
    expect(parsePlugin(manifest, { apiVersion: 1, pages: [page], panels: [panel] }, webUrl)).toEqual({
      name: 'demo',
      config: { a: 1 },
      pages: [page],
      panels: [panel],
    });
  });

  it.each([
    ['another API version', { apiVersion: 2 }, /apiVersion is 2/],
    ['nothing to show', { apiVersion: 1 }, /no pages and no panels/],
    ['no API version', {}, /apiVersion is undefined/],
    ['pages that are no list', { apiVersion: 1, pages: {} }, /must be a list/],
    ['an id unfit for a URL', { apiVersion: 1, pages: [{ id: 'a/b', title: 'x', mount }] }, /"id"/],
    ['a repeated page', { apiVersion: 1, pages: [{ id: 'a', title: 'x', mount }, { id: 'a', title: 'y', mount }] }, /repeated/],
    ['a page without title', { apiVersion: 1, pages: [{ id: 'a', title: {}, mount }] }, /"title"/],
    ['a page without mount', { apiVersion: 1, pages: [{ id: 'a', title: 'x' }] }, /"mount"/],
    ['an unknown slot', { apiVersion: 1, panels: [{ slot: 'nowhere', mount }] }, /"slot"/],
    ['a panel without mount', { apiVersion: 1, panels: [{ slot: 'systems.top' }] }, /"mount"/],
  ])('refuses %s', (_, module, message) => {
    expect(() => parsePlugin(manifest, module, webUrl)).toThrow(message);
  });
});

describe('pages and panels declared in config.yaml', () => {
  const declare = (declared: object) => ({ ...manifest, script: false, ...declared });
  const html = { id: 'news', title: 'News', html: 'my news.html' };

  it('join the ones of index.js, first', () => {
    const page = { id: 'one', title: 'One', mount };
    const plugin = parsePlugin({ ...declare({ pages: [html] }), script: true }, { apiVersion: 1, pages: [page] }, webUrl);
    expect(plugin.pages.map(({ id }) => id)).toEqual(['news', 'one']);
    expect(plugin.pages.map(({ fixed }) => fixed)).toEqual([true, undefined]);
  });

  it.each([
    ['neither html nor embed', { id: 'a', title: 'A' }, /either "html" or "embed"/],
    ['both', { ...html, embed: 'https://example.org' }, /either "html" or "embed"/],
    ['an html that is no text', { ...html, html: 5 }, /"html" must be/],
    ['a script address', { id: 'a', title: 'A', embed: 'javascript:alert(1)' }, /"embed" must be/],
    ['an incomplete address', { id: 'a', title: 'A', embed: 'https://' }, /"embed" must be/],
    ['a height with units', { id: 'a', title: 'A', embed: 'https://example.org', height: '5px' }, /"height" must be/],
    ['text', 'news.html', /must be a mapping/],
    ['the id of another page', html, /repeated/],
  ])('are refused with %s', (_, page, message) => {
    expect(() => parsePlugin(declare({ pages: [html, page] }), undefined, webUrl)).toThrow(message);
  });

  it('fail when the html file is missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, text: async () => '' })));
    const { pages: [page] } = parsePlugin(declare({ pages: [html] }), undefined, webUrl);
    const onFailure = vi.fn();
    mountPlugin(page.mount, element, context, onFailure);
    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
    expect(String(errors.mock.calls[0][1])).toMatch(/answered 404/);
    expect(fetch).toHaveBeenCalledWith('/api/plugins/demo/web/my%20news.html');
  });
});

describe('localize', () => {
  it('uses the language, then English, then whatever there is', () => {
    expect(localize('Same', 'es')).toBe('Same');
    expect(localize({ en: 'Hi', es: 'Hola' }, 'es')).toBe('Hola');
    expect(localize({ de: 'Hallo', en: 'Hi' }, 'es')).toBe('Hi');
    expect(localize({ de: 'Hallo' }, 'es')).toBe('Hallo');
  });
});

describe('mountPlugin', () => {
  it('runs the cleanup once and releases live data the plugin forgot', async () => {
    const cleanup = vi.fn();
    const onData = vi.fn();
    const unmount = mountPlugin((_, { subscribe }) => {
      subscribe('main', onData);
      return cleanup;
    }, element, context, vi.fn());
    await receive('i{"n":1}');
    expect(onData).toHaveBeenLastCalledWith({ n: 1 });
    unmount();
    unmount();
    await receive('i{"n":2}');
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(onData).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['throws', () => { throw new Error('boom'); }],
    ['rejects', async () => { throw new Error('boom'); }],
  ])('reports a mount that %s', async (_, broken) => {
    const onFailure = vi.fn();
    mountPlugin(broken, element, context, onFailure);
    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
    expect(errors).toHaveBeenCalled();
  });

  it('a broken data handler does not keep the message from the others', async () => {
    const unmount = mountPlugin((_, { subscribe }) => {
      subscribe('main', () => { throw new Error('boom'); });
    }, element, context, vi.fn());
    const other = vi.fn();
    const release = subscribeGroup('main', other);
    await receive('i{"n":1}');
    expect(other).toHaveBeenCalledWith({ n: 1 });
    unmount();
    release();
  });

  it('a mount that ends after its page was closed is cleaned up and gets no live data', async () => {
    const cleanup = vi.fn();
    const onData = vi.fn();
    let resume = () => {};
    const unmount = mountPlugin(async (_, { subscribe }: PluginContext) => {
      await new Promise<void>((resolve) => { resume = resolve; });
      subscribe('main', onData);
      return cleanup;
    }, element, context, vi.fn());
    unmount();
    resume();
    await vi.waitFor(() => expect(cleanup).toHaveBeenCalledTimes(1));
    await receive('i{"n":1}');
    expect(onData).not.toHaveBeenCalled();
  });
});

describe('live data for a late subscriber', () => {
  it('starts with the last value, but not with the last log line', async () => {
    const releases = [subscribeGroup('main', () => {}), subscribeGroup('log', () => {})];
    await receive('i{"n":7}');
    await receive('la line');
    const state = vi.fn();
    const log = vi.fn();
    releases.push(subscribeGroup('main', state), subscribeGroup('log', log));
    expect(state).toHaveBeenCalledWith({ n: 7 });
    expect(log).not.toHaveBeenCalled();
    releases.forEach((release) => release());
  });

  it('gets nothing old once everyone had left', async () => {
    const release = subscribeGroup('main', () => {});
    await receive('i{"n":7}');
    release();
    const late = vi.fn();
    subscribeGroup('main', late)();
    expect(late).not.toHaveBeenCalled();
  });

  it('refuses an unknown group', () => {
    expect(() => subscribeGroup('nope' as never, () => {})).toThrow(/unknown live data group/);
  });
});
