# Plugins del monitor

Un plugin agrega páginas y paneles al dashboard sin tocar los archivos propios del monitor, así que `git pull` nunca lo sobrescribe. Vive en su propia carpeta aquí, que git ignora. Instalarlo o cambiarlo no requiere recompilar el frontend ni reiniciar: basta recargar la página.

[English version](README.md)

- [Probar el ejemplo](#probar-el-ejemplo)
- [Qué se puede agregar y dónde](#qué-se-puede-agregar-y-dónde)
- [HTML u otro sitio, sin programar](#html-u-otro-sitio-sin-programar)
- [Con JavaScript](#con-javascript)
- [Datos en vivo](#datos-en-vivo)
- [Otros datos](#otros-datos)
- [Recetas](#recetas)
- [Seguridad](#seguridad)
- [Compartir un plugin o instalar uno ajeno](#compartir-un-plugin-o-instalar-uno-ajeno)
- [Cuando algo no aparece](#cuando-algo-no-aparece)

## Probar el ejemplo

```bash
cd plugins/example
cp config.example.yaml config.yaml
```

Recarga el dashboard: aparece un panel con las últimas llamadas arriba en la página principal, y dos páginas nuevas en el menú, bajo **Más**. Para apagarlo, pon `enabled: false` en `config.yaml`.

## Qué se puede agregar y dónde

- **Páginas** propias, con una entrada en el menú y la dirección `/plugins/<plugin>/<id>`.
- **Paneles**, arriba o abajo de lo que muestra el monitor:

```mermaid
flowchart TB
  menu["Menú: tus páginas"] --- logo["Logo y noticias"]
  logo --- allTop["all.top"]
  allTop --- top["dashboard.top, systems.top, openbridge.top, toptg.top, lastheard.top"]
  top --- page["La página del monitor"]
  page --- bottom["dashboard.bottom, systems.bottom, openbridge.bottom, toptg.bottom, lastheard.bottom"]
  bottom --- allBottom["all.bottom"]
  allBottom --- footer["Pie de página"]
```

| Slot | Página |
|------|--------|
| `all.top`, `all.bottom` | Todas. Se mantiene en su lugar mientras el visitante navega, así que un reproductor sigue sonando |
| `dashboard.top`, `dashboard.bottom` | Dashboard |
| `systems.top`, `systems.bottom` | Sistemas Enlazados |
| `openbridge.top`, `openbridge.bottom` | OpenBridge |
| `toptg.top`, `toptg.bottom` | Top TG's |
| `lastheard.top`, `lastheard.bottom` | Last Heard |

Un plugin puede tener todas las páginas y paneles que quiera. Los plugins se ordenan por nombre de carpeta; dentro de cada uno, va primero lo declarado en `config.yaml`. Una sola página va directo en la barra del menú; dos o más, contando todos los plugins, van bajo **Más**.

No es posible: poner paneles en medio de una página, agregar columnas a las tablas del monitor, ni ejecutar código o guardar datos en el servidor.

### Archivos

```
plugins/mi-plugin/
  config.yaml          # tu configuración; sin él, el plugin está apagado
  config.example.yaml  # plantilla para publicar con el plugin; el monitor nunca la lee
  web/                 # lo que el navegador puede cargar: HTML, imágenes, estilos, scripts
  web/index.js         # solo para plugins con JavaScript
```

El nombre de la carpeta puede usar letras sin tilde ni ñ, números, `-` y `_`; una carpeta con cualquier otra cosa, como un espacio, se ignora.

## HTML u otro sitio, sin programar

Basta con `config.yaml`. Cada página o panel muestra un archivo tuyo (`html`) u otro sitio (`embed`):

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

| Clave | Para | Qué es |
|-------|------|--------|
| `id` | páginas | Parte de la dirección: minúsculas, números, `-` y `_` |
| `title` | páginas | Texto del menú: uno solo, o uno por idioma (si falta, se usa el inglés) |
| `slot` | paneles | Dónde va, según la tabla de arriba |
| `html` | ambos | Nombre de un archivo de `web/` |
| `embed` | ambos | Dirección completa del sitio, que empieza con `https://` |
| `height` | `embed` | Alto en píxeles; 400 si no se indica. El ancho se ajusta a la página |

**Sobre `html`**: el archivo lleva solo el contenido, sin `<html>` ni `<body>`. Sus scripts se ejecutan, así que funciona el código que otros sitios dan para pegar (tiempo, mapas, reproductores, chat). Hay dos excepciones: el código que usa `document.write` y los scripts que esperan a que cargue la página. Para imágenes y otros archivos usa la ruta completa: `/api/plugins/mi-plugin/web/foto.jpg`.

**Sobre `embed`**: algunos sitios prohíben que los muestren dentro de otros, y el marco queda vacío o con un error; es decisión de ellos y no se puede evitar desde aquí. Busca la dirección para "insertar" o "compartir" que ofrezca el sitio. Si tu dashboard usa `https`, el otro sitio también debe usarlo.

## Con JavaScript

Para datos en vivo o cualquier cosa que cambie. `web/index.js` es un módulo de JavaScript, que se carga tal cual:

```js
export const apiVersion = 1;

function mountHello(element, { config, language, subscribe }) {
  const text = document.createElement('p');
  element.append(text);
  subscribe('main', (data) => {
    text.textContent = `${data.lastheard.length} llamadas`;
  });
}

export const pages = [
  { id: 'hello', title: { en: 'Hello', es: 'Hola' }, mount: mountHello },
];
export const panels = [
  { slot: 'dashboard.top', mount: mountHello },
];
```

- `id`, `title` y `slot` funcionan igual que en `config.yaml`, y un plugin puede usar ambos.
- **mount(element, context)** dibuja dentro de `element`, un `<div>` vacío. Puede ser `async`. Puede devolver una función que deshace lo que la página deja corriendo (temporizadores, mapas, reproductores); se llama cuando el visitante se va.
- `mount` se ejecuta de nuevo cuando el visitante cambia el idioma o el tema.

### context

| Campo | Qué es |
|-------|--------|
| `plugin` | Nombre de la carpeta del plugin |
| `config` | La sección `web:` de `config.yaml`, para tus propias opciones |
| `language` | Idioma actual: `en`, `es`... |
| `darkMode` | `true` con el tema oscuro |
| `subscribe(group, handler)` | Datos en vivo (abajo). Devuelve una función para detenerlos; también se detienen solos cuando el visitante se va |
| `navigate(path)` | Va a otra página del dashboard sin recargar: `navigate('/systems')` |

### Estilos y archivos

`new URL('logo.png', import.meta.url)` da la dirección de un archivo de `web/`. Estas variables CSS siguen el tema, también en los archivos `html`: `--adn-primary`, `--adn-text`, `--adn-text-secondary`, `--adn-background`, `--adn-paper`, `--adn-divider`. Comienza tus clases con el nombre del plugin: los estilos se comparten con toda la página.

## Datos en vivo

`subscribe` usa la conexión que el dashboard ya tiene abierta. El handler recibe de inmediato el último valor, si hay uno, y luego cada actualización.

| Grupo | Datos |
|-------|-------|
| `main` | `lastheard`: lista de [llamadas](#una-llamada), sin las más cortas (`MIN_DURATION`); `ctable`: `MASTERS`, `PEERS` y `OPENBRIDGES` |
| `lnksys` | `ctable`: `MASTERS` y `PEERS`, con cada [sistema conectado](#un-sistema-conectado) |
| `opb` | `ctable.OPENBRIDGES`: los [enlaces OpenBridge](#un-enlace-openbridge) |
| `lsthrd_log` | `rows`: lista más larga de [llamadas](#una-llamada) |
| `tgcount` | `rows`: talkgroups más usados: `tg_num`, `name`, `qso_count`, `qso_time_str`, `top_users`. Requiere `TGCOUNT_INC: true` |
| `bridge` | `btable.BRIDGES`: por talkgroup y sistema: `TS`, `TGID`, `ACTIVE` (`Connected` o `Disconnected`), `EXP_TIME`, `TO_ACTION`. Requiere `BRIDGES_INC: true` |
| `server_info` | `mode`; `info`: `version`, `systems` y otros |
| `log` | Líneas de texto, una por evento de llamada |

Cualquier campo puede faltar, y pueden aparecer otros nuevos. Para ver qué llega en tu servidor, usa `subscribe('lnksys', console.log)`.

### Una llamada

```json
{
  "date": "2026-12-27 19:56:28", "qso_time": "11", "system": "SYSTEM-1",
  "tg_num": 730, "tg_callsign": "Chile", "dmr_id": 7300001, "subscriber": ["N0CALL", "Nombre"]
}
```

`qso_time` es la duración en segundos.

### Un sistema conectado

`ctable.MASTERS` tiene una entrada por cada sistema del servidor, y cada una sus `PEERS` por DMR ID:

| Campo | Qué es |
|-------|--------|
| `CALLSIGN`, `LOCATION`, `DESCRIPTION`, `URL` | Lo que el hotspot o repetidor dice de sí mismo |
| `RX_FREQ`, `TX_FREQ`, `COLORCODE`, `SLOTS`, `TX_POWER`, `HEIGHT` | Sus datos de radio |
| `LATITUDE`, `LONGITUDE` | Posición, redondeada según la sección `MAP` |
| `SOFTWARE_ID`, `PACKAGE_ID` | Su software |
| `CONNECTED` | Tiempo conectado, como texto; `CONNECTED_SINCE` trae el momento en que se conectó, en segundos Unix |
| `TS1_STATIC`, `TS2_STATIC` | Talkgroups estáticos |
| `SINGLE_TS1`, `SINGLE_TS2` | Talkgroup que activó el usuario: `TGID` y `TO` |
| `1`, `2` | Cada slot. Durante una llamada, `TRX` es `RX` (el sistema está recibiendo a una radio) o `TX`, con `CALL`, `SUB`, `TG`, `SRC` y `DEST` |

Las direcciones IP nunca se incluyen.

### Un enlace OpenBridge

`NETWORK_ID` y `STREAMS`: las llamadas en curso, cada una como una lista que empieza con `RX` o `TX`, el indicativo y el talkgroup.

## Otros datos

Con `fetch`, las direcciones del propio monitor:

| Dirección | Qué entrega |
|-----------|-------------|
| `/api/aliases/tg-list` | Talkgroups y sus nombres (JSON) |
| `/api/aliases/bridge-list` | Servidores de la red (texto separado por tabulaciones) |
| `/api/servers/status` | Estado de los servidores de la red (JSON) |

Cualquier otra API sirve si permite consultas desde otros sitios (CORS). No uses una que necesite una clave secreta: los visitantes la verían.

## Recetas

Cada una es un `web/index.js` completo.

### Llamadas en el aire, en todas las páginas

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
    box.textContent = calls.join(' · ') || 'Nadie en el aire';
  });
}

export const panels = [{ slot: 'all.top', mount: mountOnAir }];
```

### Una página con un gráfico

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

### Datos de una API, actualizados cada minuto

```js
export const apiVersion = 1;

function mountServers(element) {
  const list = document.createElement('p');
  element.append(list);
  const refresh = async () => {
    const { servers } = await (await fetch('/api/servers/status')).json();
    const online = Object.values(servers).filter((server) => server.status === 'online');
    list.textContent = `En línea: ${online.map((server) => server.name).join(', ')}`;
  };
  const report = (error) => console.error(error);
  refresh().catch(report);
  const timer = setInterval(() => refresh().catch(report), 60000);
  return () => clearInterval(timer);
}

export const panels = [{ slot: 'systems.bottom', mount: mountServers }];
```

## Seguridad

- Un plugin se ejecuta con acceso completo al dashboard en el navegador de cada visitante, incluida la sesión de Self-service. Lo mismo vale para los scripts pegados en un archivo `html`. **Instala solo aquello en lo que confíes.** Un sitio mostrado con `embed` queda aparte y no tiene ese acceso.
- `web:`, `pages:`, `panels:` y todos los archivos de `web/` son **públicos**: cualquier visitante puede leerlos. El resto de `config.yaml` se queda en el servidor.
- Muestra indicativos, nombres y talkgroups con `textContent`, no con `innerHTML`: los escriben otras personas.

## Compartir un plugin o instalar uno ajeno

Para compartir uno, publica su carpeta, por ejemplo como un repositorio git propio: `web/`, `config.example.yaml` y un `README.md` que diga qué hace. No incluyas `config.yaml`: es de cada servidor, así que agrégalo al `.gitignore` del plugin.

Para instalar uno, después de leer qué hace:

```bash
cd plugins
git clone https://example.org/mi-plugin.git mi-plugin
cd mi-plugin
cp config.example.yaml config.yaml
```

Para actualizarlo, haz `git pull` dentro de su carpeta: tu `config.yaml` se conserva. Luego compáralo con `config.example.yaml`, por si hay opciones nuevas. Para quitarlo, borra su carpeta.

Para partir desde el ejemplo, cópialo con otro nombre (`cp -r example mi-plugin`): los cambios hechos dentro de `example/` chocarían con un `git pull` posterior del monitor.

### Docker

La imagen se reemplaza en cada actualización, así que guarda los plugins fuera de ella y móntalos donde el monitor los busca, en el servicio `adn-monitor` de tu archivo compose:

```yaml
services:
  adn-monitor:
    volumes:
      - ./monitor-plugins:/opt/adn-monitor/plugins:ro
```

## Cuando algo no aparece

Si un plugin falla, el resto del dashboard sigue funcionando. Para saber por qué:

1. Abre la consola del navegador (F12): el motivo aparece como `[plugin <nombre>]`.
2. Si ahí no hay nada, busca en el log del monitor `Plugin <nombre> skipped`: hay un error en `config.yaml`.
3. Si tampoco hay nada, revisa que el archivo se llame `config.yaml`, que diga `enabled: true` y que el nombre de la carpeta no tenga espacios ni tildes.
