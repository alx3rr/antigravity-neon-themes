# Antigravity · Neon Themes — Contexto y guía del proyecto

Este documento recoge la visión, la arquitectura, las decisiones técnicas y las reglas de trabajo del repositorio para mantener coherencia al expandir el proyecto.

## 1. Visión del proyecto

**Antigravity · Neon Themes** es una personalización visual y de telemetría ligera para la aplicación de escritorio **Google Antigravity 2.0** (Electron en Windows):

- **Cero dependencias externas:** `0` paquetes npm, solo Node.js >= 22.13 (`node:sqlite` y `WebSocket` nativos).
- **Sin modificar binarios de Antigravity:** inyecta CSS y JS en caliente vía Chrome DevTools Protocol (CDP) desde un demonio en segundo plano.
- **Acabado nativo y rendimiento:** estética Future Gadgets / neón profesional, arranque instantáneo sin pantallazo negro inicial y consumo casi nulo en reposo (`~65–70 MB` RAM, `~0%` CPU).
- **Multi-PC:** instalación y actualización en un comando desde GitHub en cualquier PC Windows.

## 2. Rutas, Git y flujo de trabajo

- **Repositorio local:** `C:\Users\aleja\Documents\antigravity_themes`
- **Remoto GitHub:** `https://github.com/alx3rr/antigravity-neon-themes` (rama `main`).
- **Configuración e inicio automático (Windows):** `C:\Users\aleja\.antigravity-neon-themes\` (`config.json`, `daemon.pid`, `AntigravityNeonThemes.vbs` registrado en `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` apuntando a `src\daemon.mjs`).
- **Regla global de estilo:** `C:\Users\aleja\.gemini\config\GEMINI.md` (gestionada por `cli.mjs` entre `<!-- antigravity-neon-themes:style:start -->` y `<!-- antigravity-neon-themes:style:end -->`).
- **Auto-push obligatorio:** tras aplicar y verificar cualquier cambio solicitado, hacer `git add`, `git commit` descriptivo y `git push origin main` automáticamente sin pedir confirmación previa. Trabajar directo en `main` salvo que se pida un PR explícitamente.
- **Verificación en vivo antes de hacer push:**
  1. `node --check` sobre los archivos modificados.
  2. `node cli.mjs install` para reiniciar el demonio e inyectar los cambios en caliente en la ventana abierta de Antigravity.
  3. Verificación real vía CDP (`discoverAntigravityTargets()` en `src/daemon.mjs`) sobre el DOM y comportamiento esperado.
- **Actualización en otros PCs:** ejecutar `node cli.mjs update` (hace `git pull --ff-only`, actualiza la regla de estilo y ejecuta `node cli.mjs install`). Si tras una actualización de Antigravity se pierden los flags CDP de los accesos directos, ejecutar `node cli.mjs relaunch`.
- **Shell en Windows:** PowerShell 5.1 (no usar `&&` ni `||`; usar `;` y comprobar `$LASTEXITCODE`).

## 3. Arquitectura del código

- `cli.mjs`: CLI con comandos `install`, `update`, `relaunch`, `status` y `uninstall`. Parchea accesos directos `.lnk` con `--remote-debugging-port=0`, configura el `.vbs` en el registro de Windows, gestiona la regla de estilo en `~/.gemini/config/GEMINI.md`, limpia restos de `.antigravity-worldline` y lanza el demonio desacoplado vía WMI (`Win32_Process.Create`).
- `src/daemon.mjs`: Demonio CDP optimizado para arranque rápido y bajo consumo:
  - Observa `%APPDATA%\Antigravity\DevToolsActivePort` con `fs.watch` (`0%` CPU en reposo; despierta en `~25 ms` al abrir Antigravity con ráfaga corta de `120 ms` durante 6 s).
  - Lee la 2.ª línea de `DevToolsActivePort` para conectar al WebSocket de navegador (`Target.setDiscoverTargets`) y detectar targets/ventanas nuevas al instante (sondeo de respaldo cada `30 s`).
  - Aplica `--wl-bg-gradient` del tema activo en la pantalla de carga inicial (`data:text/html` con `agy-loading.invalid`) para evitar el fondo `#131313`.
  - Conecta cada página en paralelo (`Promise.all`) e inyecta primero `fastCssScript` + `Page.addScriptToEvaluateOnNewDocument` + bundle completo.
  - Empuja métricas cada `3 s` solo cuando hay cambios (caché por firma + `pushInFlight`).
- `src/themes.mjs`: Define los 3 temas Future Gadgets (`WORLDLINES`), acentos (`ACCENT_SWATCHES`), normalización de configuración y generador CSS (`buildThemeCss`). Todas las variables nativas de Antigravity (`--background`, `--card`, etc.) se aplican bajo `html[data-wl-active="1"]` para que el interruptor ON/OFF restaure el estado de fábrica al instante.
- `src/browser-bundle.mjs`: Runtime JS inyectado en el renderer:
  - Logo superior izquierdo arcoíris (`app-logo-menu-trigger` y `app-icon-new-conversation-button`).
  - Coloreado de modelos, `Orchestrator`, niveles de esfuerzo (`Low`/`Medium`/`High`/`Extra High`) y permisos (`Turbo`/`Auto`/`Default`/`Strict`) con `triggerObserver` dedicado sobre los botones trigger (actualización instantánea en `~20 ms` sin impacto durante streaming).
  - Montaje de `#wl-metrics-pill` (memoria del chat junto al modelo) y `#wl-quota-pill` (icono Gemini junto a Settings).
  - Pestaña `Settings -> Neon Themes` preservando pestaña activa y scroll en hot-reload.
  - Pausa de animaciones CSS y `tick()` cuando `document.hidden` es `true` (`data-wl-doc-hidden="1"`).
- `src/metrics.mjs` y `src/protobuf.mjs`: Lector SQLite en solo lectura (`~/.gemini/antigravity/conversations/<uuid>.db` con caché por `mtimeMs + size` de `.db` y `-wal`) para calcular el `% usada` de la ventana de contexto del chat activo.
- `README.md` y `assets/`: Documentación con preview solapada estilo Catppuccin (`assets/preview.png`) y 4 capturas individuales (`fg-009-obsidian-border.png`, `fg-010-cyberpunk.png`, `fg-011-sunset.png`, `settings-panel.png`).

## 4. Estado actual de la interfaz y fixes críticos

- **3 temas activos (conservar IDs internos por compatibilidad):**
  - `border-translucent` -> `FG-009 · Obsidian Border` (cristal esmerilado con degradado rosa, morado y azul).
  - `cyberpunk` -> `FG-010 · Cyberpunk` (activo por defecto; lienzo índigo-violeta sin bordes con glow magenta/cian).
  - `border-sunset` -> `FG-011 · Sunset` (lienzo espresso con brillo cálido dorado, ámbar y rosa).
- **Panel `Settings -> Neon Themes`:** interruptor general ON/OFF, selector de temas, color de acento, sliders en vivo de `Desenfoque (Blur)` y `Opacidad del panel`, y toggles de `Memoria y cuota` y `Tipografía limpia`.
- **Modelos, esfuerzos y permisos:**
  - `neon` (degradado animado `wl-neon-flow`), `carbon` (metálico plateado/menta), `helium` (menta/celeste), `argon`, `hydrogen`, `flash`, `claude`, `gpt` y `Orchestrator` (lavanda `#c4b5fd` en trigger y menú).
  - En `[data-testid="model-selector-trigger-label"]` y `[data-wl-model]` se mantiene `overflow: visible !important`, `text-box-trim: none !important` y `line-height: 1.35 !important` para evitar cortes del glow a la derecha y recortes inferiores en descendentes (`g`, `y`, `p`) con `background-clip: text`.
  - Permisos: `Turbo` en cian eléctrico (`#38bdf8`), `Auto` verde, `Default` acento, `Strict` rosa (`#fb7185`).
  - Botón Send personalizado por tema (`--wl-send-bg`, violeta-magenta en Cyberpunk).
- **Memoria del chat (`#wl-metrics-pill`):** junto al selector de modelo. Muestra únicamente `% usada` (`< 70%` verde, `70–84%` amarillo, `>= 85%` rojo) y popover con `% usado`, `% libre`, barra y `usado / límite`.
- **Cuota restante (`#wl-quota-pill`):** icono circular de chispa Gemini a la derecha de `Settings`. Es un `div` de **solo hover** (`cursor: default`, ignora clics) que lee la cuota real (`Gemini Models` y `Claude and GPT models`, límite semanal y 5h con tiempo de reinicio) directamente desde el servicio React interno `cloudCodeService.retrieveUserQuotaSummary(true)` (argumento booleano `true`) y el store Redux `modelQuotaApi`, sin abrir menús del DOM.

## 5. Funciones descartadas (no reintroducir)

- No reintroducir `tokyo-night`, menciones a Steins;Gate / "líneas temporales", `Modo Zen` ni `animatedBg`.
- No añadir marco neón en bloques de código (`div:has(> pre)`), filas clicables de métricas, coloreado del diálogo interno `View Usage` ni difuminado horizontal en la barra de título.
- No añadir texto (`Cuota`, `%`, `Clic para actualizar`), acción de clic ni apertura de menús DOM en `#wl-quota-pill`.
- No modificar botones de Voice Mode (`voice-start-button`), salvo mantener el contraste de `.text-background` / `voice-live-pill`.
- No mostrar `tok/s`, `Generado`, `Caché` ni gráfica semanal de 7 días en la tarjeta de memoria del chat.

## 6. Estilo de respuesta

- Español natural estilo Codex/GPT: directo, sobrio, claro, sin relleno, sin exclamaciones ni emojis. Empezar con el resultado en 1–2 frases y usar listas planas cortas solo cuando aporten claridad.
