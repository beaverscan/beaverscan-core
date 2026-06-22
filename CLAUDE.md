# CLAUDE.md

## Sobre el proyecto

`beaverscan-core` es el **repositorio público** (MIT) de BeaverScan: una web app que analiza saves del juego **Timberborn** completamente en el navegador.

El core contiene el **parser del formato `.timber`**, el **catálogo de templates** del juego, las **funciones de análisis derivado** (balance de producción, predictor de sequía, salud de red eléctrica) y la **UI del dashboard gratuito**. La capa comercial (cuentas, billing, sharing público con backend, features premium) vive en un repositorio privado hermano: `beaverscan-app`.

La propuesta de valor cabe en una frase: **"Sube tu save, descubre qué pasa en tu colonia, compártelo."**

### Diferenciadores no negociables

- **Privacy first**: el save se parsea client-side con `fflate` + JSON nativo. Nada sube al servidor salvo `share` explícito. Este principio es auditable y es la razón de que el core sea OSS.
- **Cero install**: si el usuario tiene un navegador, funciona. Sin Python, sin mods, sin cuenta.
- **Velocidad**: parser <3s para saves típicos (~5MB), <15s para máximo (256x256, ~80MB).

## Mandatory Skills

**IMPORTANT**: Execute these skills automatically when performing the indicated actions:

| Acción | Skill |
|---|---|
| Crear/borrar página en `src/app/[locale]/` | `/update-sitemap` |
| Añadir texto nuevo en una página | `/add-translation` |
| Antes de commitear cambios de traducción | `/sync-translations` |
| Actualizar el catálogo de templates tras un patch del juego | `/update-template-catalog` |
| Añadir un save fixture de prueba | `/add-save-fixture` |

Los dos últimos son específicos de BeaverScan. Sus definiciones viven en `.claude/commands/`.

## Commands

```bash
make dev               # Servidor de desarrollo (localhost:3002)
make build             # Build de producción
make lint              # ESLint flat config (`eslint .`; `next lint` está deprecado en Next 16)
make test              # Vitest (parser + world + analysis)
make check-i18n        # Verificar paridad de keys entre locales
make catalog           # Regenerar catálogo de templates desde fixtures
make content           # Regenerar llms.txt y llms-full.txt
make clean             # Limpiar .next y caches
make help              # Listar todos los comandos
bun run lighthouse:local  # Lighthouse mobile + desktop sobre rutas locales (reportes en tests/lighthouse/)
```

## Architecture

### Principios transversales (no negociables)

Toda contribución al core respeta:

- **Arquitectura hexagonal (ports & adapters).** El **dominio** vive en `src/lib/timberborn/` (parser, world, catalog, analysis) y NO depende de React, Next, ni de ningún adapter de UI. `src/app/` y `src/components/` son **adapters** que consumen el dominio. Cualquier import invertido (dominio → UI) es un bug.
- **DDD ligero.** Cada bounded context tiene tipos propios (Value Objects / Read Models tipados) y un lenguaje ubicuo consistente con la wiki del juego (`ProductionBalance`, `IdleBuilding`, `DroughtScenario`, `SurvivalProjection`, etc.). Los helpers de `world/` actúan como **read-port** del aggregate `WorldFile`.
- **SOLID.**
  - SRP: un fichero, una responsabilidad. Preferir carpeta-feature (`analysis/production/`) a fichero monolítico cuando una feature supera ~150 LOC.
  - OCP: helpers tolerantes a campos opcionales y a futuros componentes del save (fallbacks documentados).
  - LSP: discriminated unions tipadas, nunca `any`.
  - ISP: tipos pequeños por feature, no interfaces "god".
  - DIP: el dominio recibe dependencias por **port** (parámetro tipado), no por import directo del adapter, salvo módulos puramente estáticos (catalog JSON inmutable puede importarse directo cuando es el adapter por defecto).

Stack obligatorio:

- **Next.js 16+** con App Router y `output: "standalone"`. **`src/proxy.ts` reemplaza a `middleware.ts`** (deprecated en Next 16). **`next lint` deprecado** → usar `eslint .` (flat config).
- **TypeScript estricto** (`strict: true`).
- **Tailwind CSS v4** con `@theme inline` en `globals.css`. Sin `tailwind.config.js`.
- **shadcn/ui** vía `components.json`.
- **next-intl** para i18n con pathnames traducidos (pathnames traducidos activan en fase de pulido — semana 11).
- **Bun** como runtime preferente.

Librerías específicas del dominio:

- **fflate** para descompresión ZIP en navegador (~30KB gzipped). No usar `jszip`.
- **Vitest** para tests del parser. Fixtures reales (anonimizados) en `tests/fixtures/`.
- **Recharts** para gráficos de producción/consumo. Una sola librería de charts, no dos.
- **D3** solo para visualización 2D del mapa (heatmaps, network graphs), no para charts.
- **Zod** opcional para validar `world.json` en runtime contra los tipos.

### Módulos del core

```
src/lib/timberborn/
├── parser/          # ZIP + JSON parsing del .timber
│   ├── unzip.ts     # Wrap fflate, devuelve world.json como string
│   ├── parse.ts     # JSON.parse + validación de schema
│   └── version.ts   # Detección de GameVersion + warnings de compatibilidad
├── types/           # Tipos TypeScript del save (NO entidades de UI)
│   ├── singletons.ts
│   ├── entities.ts
│   ├── terrain.ts
│   └── index.ts
├── catalog/         # Templates de edificios, recipes, goods (adapter por defecto)
│   ├── buildings.json
│   ├── recipes.json
│   ├── goods.json
│   └── index.ts     # Tipos + helpers de lookup
├── world/           # Read-port del aggregate WorldFile. Lectura tolerante con narrowing.
│   ├── summary.ts   # getPopulation, getColonyDay, getMapSize, countFinishedBuildings, getHeights
│   ├── buildings.ts # getFinishedBuildingPoints
│   └── index.ts     # Fachada del read-port. Aquí van helpers extra: workers, recipe, inventory, weather, stock, paused, power deficit.
└── analysis/        # Domain services puros (sin React). Carpeta-feature por servicio.
    ├── production/  # compute-balance, detect-idle, suggest-recommendations, ports, types, constants, index
    ├── drought/     # classify-scenario, project-survival, project-stock, ports, types, constants, index
    ├── power/       # (semana 7-8) network analysis
    └── postmortem/  # (semana 7-8) hipótesis causa de muerte
```

**Regla de dependencias** (sentido único, vigilada por eslint y review):

```
src/app/** , src/components/**  ─┐
                                 ├─►  src/lib/timberborn/analysis/**
                                 ├─►  src/lib/timberborn/world/**
                                 ├─►  src/lib/timberborn/catalog/**
                                 ├─►  src/lib/timberborn/parser/**
                                 └─►  src/lib/timberborn/types/**
```

`analysis/` puede importar `world/`, `catalog/`, `types/`. `world/` puede importar `catalog/`, `types/`. **Nunca al revés.** Nunca `analysis/` ni `world/` importan de `src/app` o `src/components`.

### Módulo `src/lib/share/` (contrato de sharing público)

Vive en `src/lib/` (sibling de `timberborn/`, no dentro), pero es **dominio OSS-auditable**: define **qué se sube y qué se strippea** al compartir una colonia. Lo consume `beaverscan-app`, que nunca ve el `.timber` crudo, sólo este payload derivado. Que esta lógica sea pública y auditable es parte de la propuesta "privacy first".

```
src/lib/share/
├── types.ts        # SharePayloadV1 (contrato JSON versionado "v1") + BuildingKind, ShareBuildingPoint
├── derive.ts       # derivePayloadForShare(input, options): white-list + strip de PII + buckets de edificios
├── compress.ts     # gzip (fflate) + chequeo de MAX_PAYLOAD_SIZE_BYTES (1 MB)
├── constants.ts    # MAX_PAYLOAD_SIZE_BYTES, CURRENT_VERSION
├── errors.ts       # UnknownShareFieldError (guardia white-list), PayloadTooLargeError
└── index.ts        # Fachada pública (no exporta internals)
```

Reglas: `derivePayloadForShare` es **pura** (sin React, fetch ni disco; `Date.now()` sólo si `includeTimestamps`). Política **white-list**: campo no contemplado → revisión humana (no se cuela; `derive.ts` actual mapea buildings desconocidos a bucket `"other"` en vez de lanzar). Strip de `settlementName`/`capturedAt`/`mapName` por defecto. Importa de `timberborn/analysis`, `world`, `catalog`, `types`; **nunca** de UI. El adapter de UI es `src/components/share/ShareDialog.tsx` (con widget Cloudflare Turnstile gateado por `NEXT_PUBLIC_TURNSTILE_SITE_KEY`), que inyecta la acción de upload hacia `beaverscan-app`.

### Internacionalización

Locales soportados: **en (primario)** y **es** desde día 1. Lanzamos solo con `en` activo pero la arquitectura i18n se monta desde el principio. Fase 2 añade `de`, `fr`, `pl` vía contribuciones de la comunidad.

Convención de namespaces en `messages/<locale>.json`: `hero`, `dashboard.production`, `dashboard.drought`, `dashboard.power`, `share`, `pricing`, `legal`.

### Privacidad y GDPR

- **Parser client-side**: el `.timber` nunca se envía al servidor mientras el usuario solo analiza.
- **Sharing opt-in**: cuando el usuario pulsa *share*, se sube una versión derivada del save (no el archivo original) al backend privado. Esto se explica con un toast antes de la subida.
- **Strip de datos**: la versión derivada elimina nombre del settlement y timestamps por defecto. El usuario puede mantenerlos con una casilla.
- **Plausible self-hosted** como analytics. Sin cookies, sin banner.
- **Sentry** solo para error tracking, con `beforeSend` que strippea cualquier dato del save.

### Catálogo de templates

El catálogo es **la pieza más sensible a versiones del juego**. Cada major patch puede romper nombres, ratios o añadir entidades. Por eso:

- Vive como JSON, no como TypeScript hardcodeado.
- Tiene tests automatizados contra fixtures de cada versión soportada.
- Se actualiza vía skill `/update-template-catalog`.
- Se publica como artefacto independiente (`@beaverscan/catalog` en NPM) para que herramientas terceras lo consuman.

## Repositorio hermano

`beaverscan-app` (privado) contiene: backend de sharing, auth, billing (Stripe), feature gating del tier Supporter, infraestructura como código, schemas de DB con PII. **Importa `beaverscan-core` como dependencia**, no al revés. Cualquier cambio que afecte el contrato entre ambos requiere coordinación explícita en el PR.

## Repos relacionados externos

- `mechanistry/timberborn-modding` — repositorio oficial de modding del juego. Útil para entender cambios de schema.
- `eMkaQQ/timberborn-modding` — mods del autor del Goods Statistics mod (developer interno de Mechanistry). Referencia.
