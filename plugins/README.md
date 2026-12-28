# Monitor plugins

A plugin adds pages and panels to the dashboard without touching the monitor's own files, so `git pull` never overwrites it. It lives in its own folder here, which git ignores. Installing or changing one needs no frontend rebuild and no restart: reload the page.

[Versión en español](README_es.md)

- [Try the example](#try-the-example)
- [What can be added, and where](#what-can-be-added-and-where)
- [HTML or another site, without programming](#html-or-another-site-without-programming)
- [With JavaScript](#with-javascript)
- [Live data](#live-data)
- [Other data](#other-data)
- [Recipes](#recipes)
- [Safety](#safety)
- [Share a plugin, or install someone else's](#share-a-plugin-or-install-someone-elses)
- [When something does not show](#when-something-does-not-show)

## Try the example

```bash
cd plugins/example
cp config.example.yaml config.yaml
```

Reload the dashboard: there is a panel with the last calls at the top of the home page, and two new pages in the menu, under **More**. Set `enabled: false` in `config.yaml` to turn it off.

## What can be added, and where

- **Pages** of your own, with a menu entry and the address `/plugins/<plugin>/<id>`.
- **Panels**, above or below what the monitor shows:

```mermaid
flowchart TB
  menu["Menu: your pages"] --- logo["Logo and news"]
  logo --- allTop["all.top"]
  allTop --- top["dashboard.top, systems.top, openbridge.top, toptg.top, lastheard.top"]
  top --- page["The page of the monitor"]
  page --- bottom["dashboard.bottom, systems.bottom, openbridge.bottom, toptg.bottom, lastheard.bottom"]
  bottom --- allBottom["all.bottom"]
  allBottom --- footer["Footer"]
```

| Slot | Page |
|------|------|
| `all.top`, `all.bottom` | Every page. It stays in place while the visitor moves around, so a player keeps playing |
| `dashboard.top`, `dashboard.bottom` | Dashboard |
| `systems.top`, `systems.bottom` | Linked Systems |
| `openbridge.top`, `openbridge.bottom` | OpenBridge |
| `toptg.top`, `toptg.bottom` | Top TG's |
| `lastheard.top`, `lastheard.bottom` | Last Heard |

A plugin can have as many pages and panels as it wants. Plugins are ordered by folder name; inside one, what `config.yaml` declares goes first. A single page goes straight in the menu bar; two or more, counting all plugins, go under **More**.

Not possible: panels in the middle of a page, extra columns in the monitor's tables, and code or stored data on the server.

### Files

```
plugins/my-plugin/
  config.yaml          # your settings; without it the plugin is off
  config.example.yaml  # template to publish with the plugin; the monitor never reads it
  web/                 # what the browser can load: HTML, images, styles, scripts
  web/index.js         # only for plugins with JavaScript
```

The folder name may use letters without accents, digits, `-` and `_`; a folder with anything else, such as a space, is ignored.

## HTML or another site, without programming

`config.yaml` is enough. Each page or panel shows either a file of yours (`html`) or another site (`embed`):

```yaml
enabled: true

pages:
  - id: weather
    title: { en: "Weather", es: "El tiempo" }
    embed: "https://example.org/weather"
    height: 700

panels:
  - slot: dashboard.top
    html: notice.html
```

| Key | For | What it is |
|-----|-----|------------|
| `id` | pages | Part of the address: lower case letters, digits, `-` and `_` |
| `title` | pages | Text of the menu entry: one, or one per language (English is the fallback) |
| `slot` | panels | Where it goes, from the table above |
| `html` | both | Name of a file in `web/` |
| `embed` | both | Full address of the site, starting with `https://` |
| `height` | `embed` | Height in pixels; 400 by default. The width follows the page |

**About `html`**: the file is only the content, without `<html>` or `<body>`. Its scripts run, so the code other sites give you to paste (weather, maps, players, chat) works. Two exceptions: code that uses `document.write`, and scripts that wait for the page to load. Refer to images and other files by their full path: `/api/plugins/my-plugin/web/photo.jpg`.

**About `embed`**: some sites forbid being shown inside others, and the frame stays empty or shows an error; it is their decision and cannot be avoided from here. Look for the "embed" or "share" address the site offers. If your dashboard uses `https`, the other site must too.

## With JavaScript

For live data or anything that changes. `web/index.js` is a JavaScript module, loaded as is:

```js
export const apiVersion = 1;

function mountHello(element, { config, language, subscribe }) {
  const text = document.createElement('p');
  element.append(text);
  subscribe('main', (data) => {
    text.textContent = `${data.lastheard.length} calls`;
  });
}

export const pages = [
  { id: 'hello', title: { en: 'Hello', es: 'Hola' }, mount: mountHello },
];
export const panels = [
  { slot: 'dashboard.top', mount: mountHello },
];
```

- `id`, `title` and `slot` work as in `config.yaml`, and a plugin can use both.
- **mount(element, context)** draws inside `element`, an empty `<div>`. It may be `async`. It may return a function that undoes what the page leaves running (timers, maps, players); it is called when the visitor leaves.
- `mount` runs again when the visitor changes the language or the theme.

### context

| Field | What it is |
|-------|------------|
| `plugin` | Name of the plugin's folder |
| `config` | The `web:` section of `config.yaml`, for your own settings |
| `language` | Current language: `en`, `es`... |
| `darkMode` | `true` with the dark theme |
| `subscribe(group, handler)` | Live data (below). Returns a function to stop; it also stops by itself when the visitor leaves |
| `navigate(path)` | Goes to another dashboard page without reloading: `navigate('/systems')` |

### Styles and files

`new URL('logo.png', import.meta.url)` gives the address of a file in `web/`. These CSS variables follow the theme, also in `html` files: `--adn-primary`, `--adn-text`, `--adn-text-secondary`, `--adn-background`, `--adn-paper`, `--adn-divider`. Start your class names with the plugin's name: styles are shared with the whole page.

## Live data

`subscribe` uses the connection the dashboard already has open. The handler gets the last value at once if there is one, then every update.

| Group | Data |
|-------|------|
| `main` | `lastheard`: list of [calls](#a-call), without the shortest ones (`MIN_DURATION`); `ctable`: `MASTERS`, `PEERS` and `OPENBRIDGES` |
| `lnksys` | `ctable`: `MASTERS` and `PEERS`, with every [connected system](#a-connected-system) |
| `opb` | `ctable.OPENBRIDGES`: the [OpenBridge links](#an-openbridge-link) |
| `lsthrd_log` | `rows`: longer list of [calls](#a-call) |
| `tgcount` | `rows`: most used talkgroups: `tg_num`, `name`, `qso_count`, `qso_time_str`, `top_users`. Needs `TGCOUNT_INC: true` |
| `bridge` | `btable.BRIDGES`: by talkgroup and system: `TS`, `TGID`, `ACTIVE` (`Connected` or `Disconnected`), `EXP_TIME`, `TO_ACTION`. Needs `BRIDGES_INC: true` |
| `server_info` | `mode`; `info`: `version`, `systems` and others |
| `log` | Text lines, one per call event |

Any field may be missing, and more may be added. To see what arrives on your server, use `subscribe('lnksys', console.log)`.

### A call

```json
{
  "date": "2026-12-27 19:56:28", "qso_time": "11", "system": "SYSTEM-1",
  "tg_num": 730, "tg_callsign": "Chile", "dmr_id": 7300001, "subscriber": ["N0CALL", "Name"]
}
```

`qso_time` is the length in seconds.

### A connected system

`ctable.MASTERS` has one entry per system of the server, and each one its `PEERS` by DMR ID:

| Field | What it is |
|-------|------------|
| `CALLSIGN`, `LOCATION`, `DESCRIPTION`, `URL` | What the hotspot or repeater says of itself |
| `RX_FREQ`, `TX_FREQ`, `COLORCODE`, `SLOTS`, `TX_POWER`, `HEIGHT` | Its radio settings |
| `LATITUDE`, `LONGITUDE` | Position, rounded according to the `MAP` settings |
| `SOFTWARE_ID`, `PACKAGE_ID` | Its software |
| `CONNECTED` | Time connected, as text; `CONNECTED_SINCE` has the moment it connected, in Unix seconds |
| `TS1_STATIC`, `TS2_STATIC` | Static talkgroups |
| `SINGLE_TS1`, `SINGLE_TS2` | Talkgroup the user activated: `TGID` and `TO` |
| `1`, `2` | Each slot. During a call, `TRX` is `RX` (the system is receiving a radio) or `TX`, with `CALL`, `SUB`, `TG`, `SRC` and `DEST` |

IP addresses are never included.

### An OpenBridge link

`NETWORK_ID` and `STREAMS`: the calls in progress, each one a list that starts with `RX` or `TX`, the callsign and the talkgroup.

## Other data

With `fetch`, the monitor's own addresses:

| Address | What it gives |
|---------|---------------|
| `/api/aliases/tg-list` | Talkgroups and their names (JSON) |
| `/api/aliases/bridge-list` | Servers of the network (text separated by tabs) |
| `/api/servers/status` | State of the network's servers (JSON) |

Any other API works if it allows calls from other sites (CORS). Do not use one that needs a secret key: visitors would see it.

## Recipes

Each one is a complete `web/index.js`.

### Calls on air, on every page

```js
export const apiVersion = 1;

function mountOnAir(element, { subscribe }) {
  const box = document.createElement('p');
  element.append(box);
  subscribe('main', ({ ctable }) => {
    const calls = [];
    for (const master of Object.values(ctable?.MASTERS ?? {})) {
      for (const peer of Object.values(master.PEERS ?? {})) {
        for (const slot of [1, 2]) {
          if (peer[slot]?.TRX === 'RX') calls.push(`${peer[slot].CALL} (${peer.CALLSIGN}, TS${slot})`);
        }
      }
    }
    for (const bridge of Object.values(ctable?.OPENBRIDGES ?? {})) {
      for (const [direction, call, talkgroup] of Object.values(bridge.STREAMS ?? {})) {
        if (direction === 'RX') calls.push(`${call} (${talkgroup})`);
      }
    }
    box.textContent = calls.join(' · ') || 'Nobody on air';
  });
}

export const panels = [{ slot: 'all.top', mount: mountOnAir }];
```

### A page with a chart

```js
export const apiVersion = 1;

function mountChart(element, { subscribe }) {
  subscribe('tgcount', ({ rows }) => {
    const max = Math.max(1, ...rows.map((row) => row.qso_count));
    element.replaceChildren(...rows.slice(0, 10).map((row) => {
      const bar = document.createElement('div');
      bar.textContent = `TG ${row.tg_num} ${row.name}: ${row.qso_count}`;
      bar.style.cssText = `width: ${(100 * row.qso_count) / max}%; margin: 6px 0; padding: 6px; `
        + 'white-space: nowrap; border-left: 6px solid var(--adn-primary); background: var(--adn-paper)';
      return bar;
    }));
  });
}

export const pages = [{ id: 'top', title: { en: 'TG chart', es: 'Gráfico de TG' }, mount: mountChart }];
```

### Data from an API, refreshed every minute

```js
export const apiVersion = 1;

function mountServers(element) {
  const list = document.createElement('p');
  element.append(list);
  const refresh = async () => {
    const { servers } = await (await fetch('/api/servers/status')).json();
    const online = Object.values(servers).filter((server) => server.status === 'online');
    list.textContent = `Online: ${online.map((server) => server.name).join(', ')}`;
  };
  const report = (error) => console.error(error);
  refresh().catch(report);
  const timer = setInterval(() => refresh().catch(report), 60000);
  return () => clearInterval(timer);
}

export const panels = [{ slot: 'systems.bottom', mount: mountServers }];
```

## Safety

- A plugin runs with full access to the dashboard in each visitor's browser, including the Self-service session. The same goes for scripts pasted in an `html` file. **Install only what you trust.** A site shown with `embed` stays apart and has no such access.
- `web:`, `pages:`, `panels:` and every file in `web/` are **public**: any visitor can read them. The rest of `config.yaml` stays on the server.
- Show callsigns, names and talkgroups with `textContent`, not `innerHTML`: other people write them.

## Share a plugin, or install someone else's

To share one, publish its folder, for instance as a git repository of its own: `web/`, `config.example.yaml` and a `README.md` saying what it does. Leave out `config.yaml`: it is each server's own, so list it in the plugin's `.gitignore`.

To install one, after reading what it does:

```bash
cd plugins
git clone https://example.org/my-plugin.git my-plugin
cd my-plugin
cp config.example.yaml config.yaml
```

To update it, `git pull` inside its folder: your `config.yaml` stays. Then compare it with `config.example.yaml`, in case there are new settings. To remove it, delete its folder.

To base one on the example, copy it under another name (`cp -r example my-plugin`): changes made inside `example/` would clash with a later `git pull` of the monitor.

### Docker

The image is replaced on every update, so keep the plugins outside it and mount them where the monitor looks for them, in the `adn-monitor` service of your compose file:

```yaml
services:
  adn-monitor:
    volumes:
      - ./monitor-plugins:/opt/adn-monitor/plugins:ro
```

## When something does not show

If a plugin fails, the rest of the dashboard keeps working. To find out why:

1. Open the browser console (F12): the reason appears as `[plugin <name>]`.
2. If there is nothing there, look in the monitor's log for `Plugin <name> skipped`: `config.yaml` has a mistake.
3. If there is nothing there either, check that the file is called `config.yaml`, that it says `enabled: true`, and that the folder name has no spaces or accents.
