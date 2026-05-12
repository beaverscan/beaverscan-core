# RULES.md — Arquitectura y convenciones de `beaverscan-core`

Convenciones técnicas para este repositorio. **Foco**: stack, estructura de directorios, organización del parser, dónde vive cada cosa.

---

## 1. Stack base obligatorio

- **Next.js 16+** con App Router y `output: "standalone"` (`next.config.ts`).
- **TypeScript estricto** (`"strict": true`, `"noEmit": true`).
- **Tailwind CSS v4** vía `@tailwindcss/postcss` — sin `tailwind.config.js`. Tokens en `src/app/globals.css` con `@theme inline`.
- **shadcn/ui** registrado en `components.json` con alias `@/components/ui`.
- **next-intl** para i18n con `en` (primario) y `es` (secundario).
- **Bun** como runtime preferente; `package-lock.json` solo como fallback.
- Path alias único: `"@/*": ["./src/*"]`. Nunca rutas relativas largas (`../../..`).

### Librerías específicas del dominio

- **fflate** para descompresión ZIP en navegador (~30KB gzipped). **No** usar `jszip`.
- **Vitest** para tests del parser y de análisis.
- **Recharts** para gráficos. Una librería de charts, no dos.
- **D3** solo para visualización 2D del mapa (heatmaps, network graphs). No para charts.
- **Zod** opcional para validar `world.json` en runtime contra los tipos.

---

## 2. Estructura de directorios (raíz)

```
.
├── CLAUDE.md
├── AGENTS.md
├── README.md              # Público, en inglés
├── RULES.md
├── CONTRIBUTING.md        # Público, en inglés
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── LICENSE                # MIT
├── Makefile               # Comandos canónicos
├── components.json        # Config shadcn/ui
├── next.config.ts
├── tsconfig.json
├── eslint.config.mjs
├── postcss.config.mjs
├── messages/              # i18n
│   ├── en.json            # Primario
│   └── es.json
├── content/               # MDX por locale si aplica (changelog, docs largos)
│   └── changelog/{en,es}/
├── public/                # Assets servidos tal cual
├── docs/                  # Documentación interna (ADRs, save-format-notes)
├── tests/
│   └── fixtures/          # Saves anonimizados para tests del parser
├── scripts/               # .mts / .mjs (generate-site-content, update-catalog)
└── src/
```

### Reglas de la raíz

- **Una sola fuente para comandos**: `Makefile`. `package.json` expone solo los scripts mínimos que el Makefile invoca.
- **Documentación viva fuera de `src/`**: en `docs/` o en la raíz si es de proyecto. `src/` solo contiene código.
- **No crear `README.md` por subcarpeta**. Si hace falta, va en `docs/<area>-<tema>.md`.
- **`.env.example` siempre commiteado**, `.env*` reales en `.gitignore`.
- **`tests/fixtures/`** contiene saves **anonimizados** (sin nombres de settlement personales, sin timestamps reales). Cada fixture lleva un README breve documentando versión del juego y edge case ejercitado.

---

## 3. Estructura de `public/`

`public/` se sirve tal cual desde la raíz del dominio.

```
public/
├── favicon.ico
├── manifest.json          # PWA, referenciado desde layout [locale]
├── robots.txt             # NO crear: lo genera src/app/robots.ts
├── sitemap.xml            # NO crear: lo genera src/app/sitemap.ts
├── llms.txt               # Generado por scripts/, no editar a mano
├── llms-full.txt
└── images/
    ├── logo.svg           # Consumido por <Logo />
    ├── icon.svg
    ├── icon-32.png
    ├── icon-192.png
    ├── icon-512.png
    ├── apple-touch-icon.png
    ├── og-image.png       # 1200×630
    └── <feature>/         # Agrupados por contexto (dashboard/, landing/, ...)
```

### Reglas de `public/`

- Solo assets estáticos públicos. **Nada de credenciales, dumps, saves reales, exports privados**.
- **Nunca** `robots.txt` ni `sitemap.xml` físicos: los generan `src/app/robots.ts` y `src/app/sitemap.ts`.
- **Naming**: `kebab-case`, sin espacios, sin acentos, sin mayúsculas.
- **Formatos**:
  - SVG para logos, iconos, marcas.
  - WebP para fotos e ilustraciones. PNG solo para iconos del manifest, `apple-touch-icon` y `og-image`.
  - No JPEG salvo necesidad explícita. No GIF (usar `<video>` con WebM/MP4).
- **Optimización**: `svgo` para SVG, `cwebp -q 80` para WebP. Comprimir antes de commitear.
- **OG por defecto** en `/images/og-image.png` (1200×630). Para OG dinámicas, `opengraph-image.tsx` en la página correspondiente.
- **PWA**: `manifest.json` con `theme_color` alineado al `--color-primary`. Si cambia la paleta, sincronizar manifest.
- **`llms.txt` / `llms-full.txt`** generados por `make content`. **No** editar a mano.
- **Rutas en JSX** siempre con `/` inicial (`src="/images/logo.svg"`). Nunca `import` desde `public/`.
- **`Logo`** (en `src/components/Logo.tsx`) es la única vía para renderizar el logo. No `<img src="/images/logo.svg">` ad-hoc.

---

## 4. Estructura de `src/`

```
src/
├── app/
│   ├── layout.tsx                # Root layout mínimo
│   ├── globals.css               # Tokens CSS + @theme inline + shadcn vars
│   ├── sitemap.ts                # Generado desde routing.pathnames
│   ├── robots.ts
│   ├── [locale]/
│   │   ├── layout.tsx            # Header, Footer, providers, fonts, JSON-LD global
│   │   ├── page.tsx              # Landing + upload zone
│   │   └── <slug>/page.tsx       # post-mortem, drought, network, pricing, etc.
│   └── api/                      # Route handlers (server-only) si los hubiera
│       └── <recurso>/route.ts
├── components/
│   ├── ui/                       # shadcn/ui primitives — NO tocar a mano
│   ├── landing/                  # Bloques reutilizables (Section, PageHero, ...)
│   │   └── index.ts              # Barrel export
│   ├── dashboard/                # Componentes del dashboard (charts, heatmaps, ...)
│   ├── upload/                   # Drop zone, parser progress, error states
│   └── *.tsx                     # Globales (Header, Footer, Logo, JsonLd, ...)
├── contexts/                     # React Context providers (uno por archivo)
├── hooks/                        # use*.ts, uno por archivo
├── i18n/
│   ├── routing.ts                # defineRouting + pathnames traducidos
│   ├── navigation.ts             # Re-export de Link/redirect/usePathname/getPathname
│   └── request.ts                # getRequestConfig + import dinámico de messages
├── lib/
│   ├── utils.ts                  # cn() y helpers transversales
│   ├── metadata.ts               # getAlternates() para hreflang/canonical
│   └── timberborn/               # NÚCLEO del proyecto
│       ├── parser/
│       │   ├── unzip.ts          # fflate wrap, devuelve world.json como string
│       │   ├── parse.ts          # JSON.parse + validación de schema
│       │   ├── version.ts        # Detección de GameVersion + warnings
│       │   └── index.ts          # API pública: parseSave(file: File): Promise<Save>
│       ├── types/
│       │   ├── save.ts           # Tipo raíz Save
│       │   ├── singletons.ts     # WaterMap, ContaminationMap, MapSize, ...
│       │   ├── entities.ts       # TemplateName + componentes
│       │   ├── terrain.ts        # Heights, water levels
│       │   └── index.ts
│       ├── catalog/
│       │   ├── buildings.json
│       │   ├── recipes.json
│       │   ├── goods.json
│       │   └── index.ts          # Tipos + helpers de lookup
│       └── analysis/
│           ├── production.ts     # Balance de producción/consumo
│           ├── drought.ts        # Predictor de sequía
│           ├── power.ts          # Salud de la red eléctrica
│           ├── postmortem.ts     # Causa de muerte de la colonia
│           └── index.ts
└── middleware.ts                 # Detección de locale (next-intl)
```

### Reglas de `src/`

- **`src/app/[locale]/` = público**. Si hay zonas privadas (admin), fuera del `[locale]`.
- **Una página por carpeta**: `src/app/[locale]/<slug>/page.tsx`. La traducción del segmento se resuelve en `routing.ts`, **no creando carpetas duplicadas** (`/share/` y `/compartir/`).
- **Componentes**:
  - `components/ui/` solo se modifica vía `npx shadcn add`.
  - Bloques compositivos reutilizables en landings → `components/landing/` con barrel `index.ts`.
  - Componentes específicos de una feature (dashboard, upload, share) → `components/<feature>/`.
  - Componentes globales del layout (Header, Footer, Logo, CookieBanner, JsonLd) → raíz de `components/`.
- **`contexts/` y `hooks/`**: un archivo por context/hook. Sin barrels.
- **`lib/`** es código sin React. Si necesitas un hook va a `hooks/`. Si necesitas un componente va a `components/`.
- **`lib/timberborn/`** es el corazón del repo. Reglas adicionales en sección 5.

---

## 5. `lib/timberborn/` — reglas del parser y análisis

Esta zona se publica como artefacto independiente y debe respetar invariantes estrictas.

### Parser

- **Función pública**: `parseSave(file: File | ArrayBuffer): Promise<Save>`. Solo este punto de entrada.
- **Cero side effects**. No logs, no analytics, no fetches. Solo computación pura.
- **Errores tipados**: clases `UnzipError`, `JsonParseError`, `SchemaError`, `UnsupportedVersionError`. Nunca lanzar strings.
- **Tolerancia a versión**: leer `GameVersion` y emitir warnings (no errores) si la versión es desconocida pero el shape es compatible.
- **Streaming opcional** para saves grandes: API alternativa `parseSaveStream(stream): AsyncIterable<Chunk>` (fase 2).

### Types

- **No `any`**. Si la API del save tiene campos desconocidos, tiparlos como `unknown` y exponer un helper de runtime check.
- **Sin entidades de UI**: los tipos representan el contenido del `.timber`, no estados de React.
- **Schema versionado**: cuando el juego rompe el shape, se mantiene tipo `SaveV1`, `SaveV2`... + un union `Save = SaveV1 | SaveV2`.

### Catalog

- Vive como **JSON**, no como TypeScript hardcodeado.
- Tests automatizados contra fixtures de cada versión soportada.
- Se actualiza vía skill `/update-template-catalog`.
- Cada item lleva `firstSeenVersion` y opcionalmente `lastSeenVersion`.
- Se publica como artefacto independiente `@beaverscan/catalog` en NPM.

### Analysis

- **Funciones puras**: `(save: Save) => Result`. Sin React, sin fetch, sin hooks.
- **Determinismo**: dos llamadas con el mismo `Save` deben devolver el mismo `Result`. No `Math.random()`, no `Date.now()`.
- **Resultados tipados**: cada análisis exporta su tipo `Result`. Nada de objetos amorfos.
- **Tests**: cada función tiene al menos un test con fixture real que la ejercite.

---

## 6. Páginas: contrato obligatorio

Toda `src/app/[locale]/<slug>/page.tsx` debe:

1. Exportar `generateStaticParams()` devolviendo los locales.
2. Exportar `generateMetadata` con `alternates` para hreflang/canonical (usar `getAlternates` de `lib/metadata.ts`).
3. Llamar `setRequestLocale(locale)` antes de cualquier `getTranslations(...)`.
4. **No** importar `Link` de `next/link`. Siempre `@/i18n/navigation`.
5. **Cero strings hardcodeados**: cualquier texto visible pasa por `t()`.

---

## 7. i18n

- **Rutas**: `src/i18n/routing.ts` declara `pathnames`. Crear/borrar página:
  1. Crear/borrar carpeta en `src/app/[locale]/`.
  2. Editar `routing.ts` (clave canónica en inglés + traducción `es`).
  3. Regenerar `sitemap.ts` (lo hace solo).
  4. Añadir/quitar redirects en `next.config.ts` si procede.
- **Traducciones**: `messages/<locale>.json`. Estructura por namespace coincidente con componente o página (`hero`, `dashboard.production`, `dashboard.drought`, `share`, `pricing`, `legal`).
- **Toda key existe en todos los locales** — verificar con `make check-i18n`.
- **`x-default` apunta al locale primario** (`en`). No tocar a mano.

---

## 8. Estilos y theming

- **Una sola hoja**: `src/app/globals.css`. No `*.module.css` salvo casos extremos.
- **Tokens semánticos** como CSS vars en `:root` y `.dark`, mapeados a Tailwind con `@theme inline`.
- **No** valores hex/rgb directos en JSX. Si falta un token, añadirlo en `globals.css`.
- **shadcn vars** (`--background`, `--foreground`, `--primary`, ...) mapeadas a las vars del proyecto, no sobrescritas con `oklch()` nuevos.
- **Dark mode**: `@custom-variant dark (&:where(.dark, .dark *))` + script inline en `<head>` que aplica `.dark` desde `localStorage` antes del primer paint.
- **Fuentes** vía `next/font/google` en el layout `[locale]`, expuestas como CSS vars (`--font-sans`, `--font-mono`).

---

## 9. SEO y metadata

- **`src/lib/metadata.ts`** centraliza `getAlternates(pathname, locale)`. **Nunca** construir hreflang a mano.
- **`src/app/sitemap.ts`** se genera desde `routing.pathnames`. No mantener listas paralelas.
- **`src/app/robots.ts`** programático.
- **JSON-LD** centralizado en `src/components/JsonLd.tsx` con componentes nombrados (`WebSiteJsonLd`, `SoftwareApplicationJsonLd`). Las páginas los importan; no inyectar `<script type="application/ld+json">` ad-hoc.
- **Redirects de URLs legacy** en `next.config.ts` (`async redirects()`), nunca en middleware.

---

## 10. Convenciones de archivos

- **Componentes React**: `PascalCase.tsx` (`ColonyDashboard.tsx`).
- **Hooks**: `useCamelCase.ts`.
- **Utilidades / lib**: `kebab-case.ts` o `camelCase.ts` (mantener estilo del directorio).
- **Rutas Next**: `page.tsx`, `layout.tsx`, `route.ts`, `loading.tsx`, `not-found.tsx`.
- **Un `export default` por componente** + named exports para variantes/subcomponentes.
- **Server Components por defecto**. `"use client"` solo cuando es imprescindible (estado, eventos, hooks de browser, `fflate`).
- **`params` y `searchParams` son `Promise`** en Next 16: `const { locale } = await params;`.

---

## 11. Privacidad — invariantes que no se pueden romper

Estas invariantes son la razón de ser del proyecto. Cualquier PR que las viole se rechaza.

- **El parser corre 100% en el navegador**. El save nunca se envía a un servidor mientras el usuario solo analiza.
- **Cualquier fetch a `beaverscan-app`** (backend privado) requiere acción explícita del usuario (clic en *share*, login para Supporter, etc.). Nada de auto-upload silencioso.
- **Sharing strippea PII por defecto**: nombre del settlement y timestamps reales fuera. El usuario puede mantenerlos opt-in con casilla explícita.
- **Sentry (si se usa) lleva `beforeSend`** que elimina cualquier payload del save antes de enviar.
- **Analytics**: solo Plausible self-hosted, sin cookies, sin banner GDPR necesario.

---

## 12. Skills automáticos (Claude Code)

Disparadores declarados en `CLAUDE.md` y `AGENTS.md`:

| Acción | Skill |
|---|---|
| Crear/borrar página en `src/app/[locale]/` | `/update-sitemap` |
| Añadir texto nuevo en una página | `/add-translation` |
| Antes de commitear cambios de traducción | `/sync-translations` |
| Actualizar catálogo de templates tras un patch | `/update-template-catalog` |
| Añadir un save fixture de prueba | `/add-save-fixture` |

Implementación en `.claude/commands/<nombre>.md`.

---

## 13. Checklist al añadir una página

1. Crear `src/app/[locale]/<slug>/page.tsx` con `generateStaticParams` + `generateMetadata`.
2. Añadir entrada en `routing.pathnames`.
3. Crear namespace en `messages/en.json` y `messages/es.json` (mismas keys).
4. Reutilizar `components/landing/*`. **No** duplicar layout.
5. Si hay JSON-LD específico, añadir a `components/JsonLd.tsx`.
6. Verificar `make check-i18n` antes de commitear.
7. Si la URL antigua existía, añadir `redirect` permanente en `next.config.ts`.

---

## 14. Lo que NO hacer

- ❌ Importar `next/link` directamente.
- ❌ Crear `src/pages/` (Pages Router). Solo App Router.
- ❌ Mezclar idiomas en una misma carpeta.
- ❌ Hardcodear strings visibles.
- ❌ Tocar `src/components/ui/*` a mano. Usar `npx shadcn add`.
- ❌ Duplicar tokens de color en JSX (`className="text-[#0099FF]"`).
- ❌ Mantener listas paralelas de rutas en `sitemap.ts`. Fuente única: `routing.pathnames`.
- ❌ Crear `README.md` por subcarpeta. Va a `docs/`.
- ❌ Mezclar `lib/` (sin React) con `hooks/` o `components/`.
- ❌ Importar con rutas relativas largas. Usar `@/`.
- ❌ Crear `public/robots.txt` o `public/sitemap.xml` físicos.
- ❌ Subir a `public/` material privado, dumps, capturas debug, exports de diseño.
- ❌ Editar `public/llms.txt` o `public/llms-full.txt` a mano.
- ❌ Usar `any` en `lib/timberborn/`. Si el shape es desconocido, `unknown` + check de runtime.
- ❌ Side effects en `lib/timberborn/parser/` o `lib/timberborn/analysis/`. Funciones puras.
- ❌ Commitear saves reales en `tests/fixtures/`. Anonimizar siempre.
