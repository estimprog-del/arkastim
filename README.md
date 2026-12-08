# ARKASTIM

**Arcade moderno de rompe-ladrillos** hecho con HTML5 Canvas, TypeScript y Vite. 10 niveles, power-ups, fondos generados por código, audio sintetizado, PWA offline y despliegue automático en GitHub Pages.

- **Desarrollador:** estimprog · estimprog@gmail.com
- **Sitio:** https://estimprog-del.github.io/arkastim/
- **Repositorio:** https://github.com/estimprog-del/arkastim
- **Despliegue previsto:** `https://estimprog-del.github.io/arkastim/`

---

## Características

### Juego
- Motor propio a **60 FPS** con `requestAnimationFrame` y física de subpasos fijos a **240 Hz**.
- **10 niveles progresivos** con disposiciones distintas de ladrillos normales, reforzados, resistentes, indestructibles y explosivos.
- **10 fondos temáticos** procedurales: rejilla retro, synthwave, circuito, espacio, plasma, aurora, hexágonos, matrix, plano técnico y lava.
- **Power-ups:** paleta ancha, multibola, láser, bola de fuego, vida extra e imán.
- Combo y multiplicador de puntuación (hasta x5), vidas, récord persistente y desbloqueo de niveles.
- Partículas, estelas, screen-shake y animaciones con respeto a `prefers-reduced-motion`.
- Controles para **ratón, teclado y táctil**.

### Técnico
- Vite + TypeScript en modo estricto, sin dependencias de runtime.
- Canvas escalable y responsive (probado de 320 px a escritorio, vertical y horizontal).
- Audio 100% procedural con **Web Audio API**: efectos retro y música sintetizada, sin archivos MP3.
- **PWA** con `manifest.json`, Service Worker personalizado, caché offline y actualización segura.
- **AdSense** condicionado al consentimiento de cookies.
- Contador anónimo de visitas con `sessionStorage` para incrementar una sola vez por sesión.
- Iconos de marca generados por un script propio de Node (PNG/ICO/SVG sin dependencias).

---

## Stack

| Capa | Tecnología |
| --- | --- |
| Build | Vite 8 |
| Lenguaje | TypeScript 7 (strict) |
| Render | HTML5 Canvas 2D |
| Audio | Web Audio API |
| PWA | Service Worker propio + Web App Manifest |
| Tests | Vitest |
| Deploy | GitHub Actions → GitHub Pages |

---

## Requisitos

- Node.js 22 o superior (el workflow usa Node 22).
- npm 10 o superior.

## Instalación

```bash
git clone https://github.com/estimprog-del/arkastim.git
cd arkastim
npm install
cp .env.example .env   # en Windows: copy .env.example .env
npm run dev
```

Vite sirve la app en `http://localhost:5173/arkastim/` porque `base` está configurado como `/arkastim/`.

### Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo con HMR |
| `npm run build` | Typecheck (`tsc --noEmit`) + build de Vite + generación de `dist/sw.js` |
| `npm run preview` | Sirve el build de producción |
| `npm test` | Tests de física/colisiones y validación de niveles |
| `npm run icons` | Regenera `favicon.ico`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` y `favicon.svg` |

---

## Controles

| Dispositivo | Acción |
| --- | --- |
| Ratón | Mover la paleta |
| Táctil | Arrastrar el dedo por el campo de juego |
| ← → / A D | Mover la paleta |
| Espacio / Enter | Lanzar la bola o disparar el láser |
| P / Esc | Pausar o reanudar |
| M | Silenciar / activar sonido |

En móvil, el campo se adapta al alto disponible y los anuncios nunca se dibujan sobre el canvas.

---

## Power-ups

| Icono | Power-up | Efecto |
| --- | --- | --- |
| ▬ | Paleta ancha | +65 % de ancho durante 16 s |
| ●●● | Multibola | Duplica bolas hasta un máximo de 7 |
| ↟ | Láser | Dispara proyectiles con Espacio o toque |
| 🔥 | Bola de fuego | Atraviesa ladrillos durante 11 s |
| ♥ | Vida extra | +1 vida (máximo 9) |
| ∩ | Imán | La bola se pega a la paleta al tocarla |

---

## Estructura del proyecto

```text
.
├─ .github/workflows/deploy.yml   # CI/CD a GitHub Pages
├─ public/
│  ├─ manifest.json              # PWA (start_url y scope /arkastim/)
│  └─ icons/                     # iconos generados
├─ scripts/
│  ├─ generate-icons.mjs         # rasterizador + PNG/ICO/SVG propios
│  ├─ generate-sw.mjs            # precache del build y versión del SW
│  └─ sw-template.js             # plantilla del Service Worker
├─ src/
│  ├─ game/                      # motor, física, niveles, fondos, audio, partículas
│  ├─ platform/                  # storage, consentimiento, AdSense, PWA, visitas
│  ├─ ui/                        # pantallas, HUD, modales y textos legales
│  ├─ main.ts                    # composición de la app
│  └─ style.css
├─ index.html
├─ vite.config.ts
└─ tsconfig.json
```

---

## Variables de entorno

Crea `.env` a partir de `.env.example`. **`.env` está en `.gitignore` y nunca debe subirse al repositorio.**

| Variable | Uso | Ejemplo |
| --- | --- | --- |
| `VITE_ADSENSE_CLIENT_ID` | ID de editor de AdSense | `ca-pub-1234567890123456` |
| `VITE_ADSENSE_SLOT_BANNER` | Slot del banner inferior | `1234567890` |
| `VITE_ADSENSE_SLOT_INTERSTITIAL` | Slot de Game Over / nivel completado | `0987654321` |
| `VITE_VISITS_NAMESPACE` | Namespace del contador | `estimprog` |
| `VITE_VISITS_KEY` | Clave del contador | `arkastim` |

Si los IDs de AdSense están vacíos o son placeholders (`XXXX`), la publicidad se desactiva sin romper la interfaz. En desarrollo se muestra un placeholder discreto.

---

## Publicidad y consentimiento

1. Al cargar, se muestra el **banner de cookies** si no hay una decisión guardada.
2. El script de AdSense **sólo se inyecta** si el usuario acepta la publicidad (o la habilita en «Configurar»).
3. Si rechaza, no se carga AdSense y los contenedores permanecen ocultos.
4. Los anuncios se colocan **fuera del canvas** (banner inferior) o en pantallas de resultado (Game Over / nivel completado), nunca sobre la partida.
5. La preferencia se guarda en `localStorage` y puede cambiarse desde «Configurar cookies» en el pie.

Los textos completos de Privacidad, Cookies y Aviso Legal están en `src/ui/legal.ts` y accesibles desde el footer.

---

## PWA y actualización segura

El Service Worker se genera en el build con la lista exacta de assets y una versión derivada de su hash.

- Al instalarse una nueva versión **no se activa sola**: `sw-template.js` no llama a `skipWaiting()` durante `install`.
- `src/platform/pwa.ts` detecta el worker en estado `waiting` y muestra «Nueva versión lista» **sólo en la pantalla MENU**.
- Si hay una partida en curso (`PLAYING`) o pausada (`PAUSED`), la actualización queda retenida. Nunca se recarga la app en esos estados.
- Al confirmar, se envía `SKIP_WAITING` y se recarga la página una vez que el nuevo worker controla el cliente.

También se verificó el funcionamiento offline: la navegación cae al `index.html` cacheado si no hay red.

---

## Contador de visitas

Se usa [Abacus](https://abacus.jasoncameron.dev), una API gratuita de contadores sin servidor propio:

```text
GET https://abacus.jasoncameron.dev/hit/<namespace>/<key>
→ { "value": 42 }
```

- Sólo se incrementa **una vez por sesión** (`sessionStorage`).
- El número se cachea en `localStorage`.
- Ante error de red, CORS, timeout o adblocker, el badge se oculta silenciosamente y el juego sigue funcionando.

---

## Despliegue en GitHub Pages

1. Sube el proyecto a un repositorio llamado **`arkastim`** (o ajusta la base, ver más abajo).
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Configura los secretos en **Settings → Secrets and variables → Actions**:
   - Secrets: `VITE_ADSENSE_CLIENT_ID`, `VITE_ADSENSE_SLOT_BANNER`, `VITE_ADSENSE_SLOT_INTERSTITIAL`.
   - Variables (opcionales): `VITE_VISITS_NAMESPACE`, `VITE_VISITS_KEY`.
4. Haz `push` a `main`. El workflow `.github/workflows/deploy.yml` instala, compila y publica `dist`.
5. La app quedará en `https://estimprog-del.github.io/arkastim/`.

### Si el repositorio no se llama `arkastim`

La ruta `/arkastim/` está asumida en varios lugares. Cámbiala en:

- `vite.config.ts` → `base`
- `public/manifest.json` → `id`, `start_url`, `scope` e iconos
- `scripts/sw-template.js` → `BASE`
- `scripts/generate-sw.mjs` → `BASE`

Con otro nombre de repositorio, por ejemplo `mi-juego`, usa `/mi-juego/` en todos ellos.

### Si la web publicada muestra errores 404 de `/src/main.ts` o `/manifest.json`

Eso significa que GitHub Pages está publicando la rama `main` tal cual (el código fuente), no el resultado de `npm run build`. La solución es:

1. **Settings → Pages → Build and deployment → Source: GitHub Actions** (no «Deploy from a branch»).
2. Volver a ejecutar el workflow **Deploy ARKASTIM to GitHub Pages** desde la pestaña Actions (o hacer un nuevo push a `main`).
3. Recargar con caché limpia.

El workflow intenta configurar esa opción automáticamente si el token tiene permiso de Pages; si no, muestra un aviso y hay que hacerlo a mano.

---

## Tests y auditorías

```bash
npm test
npm run build
```

- Tests de colisión círculo–rectángulo, esquinas, centro dentro del rect, reflexión, normalización de velocidad, anti-bucle horizontal y validación de los 10 niveles.
- **Auditoría de física:** subpasos a 240 Hz, velocidad máxima acotada, mínimo de componente vertical tras cada rebote, nudges anti-atasco y corrección de penetración.
- **Auditoría responsive:** probado a 320, 390 y 844 px de ancho, vertical y horizontal, sin overflow del body y sin solapamiento entre canvas y anuncios.
- **Auditoría PWA:** offline real, actualización retenida durante la partida y aplicada sólo al volver al menú.
- **Auditoría legal/ads:** sin consentimiento no se inyecta AdSense; el contador se oculta si falla; `.env` ignorado por git.
- El build final termina sin errores de TypeScript ni de empaquetado.

---

## Privacidad (resumen)

- No hay cuentas ni formularios.
- Récords, progreso, sonido y consentimiento se guardan sólo en tu navegador.
- La publicidad de Google AdSense es opcional y requiere consentimiento.
- El contador de visitas es agregado y anónimo.
- Contacto: **estimprog@gmail.com**.

Los detalles completos están en la app: **Privacidad · Cookies · Aviso legal**.

---

## Créditos

Diseñado y desarrollado por **estimprog**. Todos los gráficos, fondos, sonidos e iconos se generan por código; no se utilizan assets externos. Hecho con Vite, TypeScript y Canvas 2D.
