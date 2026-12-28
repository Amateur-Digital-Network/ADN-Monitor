export const apiVersion = 1;

const TEXTS = {
  en: { calls: 'Last calls', systems: 'Connected hotspots', none: 'Nothing yet' },
  es: { calls: 'Últimas llamadas', systems: 'Hotspots conectados', none: 'Nada todavía' },
};
const textsFor = (language) => TEXTS[language] ?? TEXTS.en;

function addStyles(element) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('style.css', import.meta.url).href;
  element.append(link);
}

function addBox(element, title) {
  const box = document.createElement('div');
  box.className = 'example-box';
  const heading = document.createElement('h3');
  heading.textContent = title;
  const content = document.createElement('div');
  box.append(heading, content);
  element.append(box);
  return content;
}

function showList(content, items, emptyText) {
  if (items.length === 0) {
    content.className = 'example-empty';
    content.textContent = emptyText;
    return;
  }
  const list = document.createElement('ul');
  for (const item of items) {
    const entry = document.createElement('li');
    // textContent, never innerHTML: names and callsigns are written by other people.
    entry.textContent = item;
    list.append(entry);
  }
  content.className = '';
  content.replaceChildren(list);
}

function mountCalls(element, { config, language, subscribe }) {
  const texts = textsFor(language);
  addStyles(element);
  const content = addBox(element, texts.calls);
  subscribe('main', (data) => {
    const rows = (data?.lastheard ?? []).slice(0, config.max_calls ?? 5);
    showList(content, rows.map((row) => `${row.subscriber[0] || row.dmr_id} → TG ${row.tg_num}`), texts.none);
  });
}

function mountSystems(element, { language, subscribe }) {
  const texts = textsFor(language);
  addStyles(element);
  const content = addBox(element, texts.systems);
  subscribe('lnksys', (data) => {
    const peers = Object.values(data?.ctable?.MASTERS ?? {}).flatMap((master) => Object.values(master.PEERS ?? {}));
    showList(content, peers.map((peer) => peer.CALLSIGN), texts.none);
  });
}

export const pages = [
  { id: 'hotspots', title: { en: 'Hotspots', es: 'Hotspots' }, mount: mountSystems },
];

export const panels = [{ slot: 'dashboard.top', mount: mountCalls }];
