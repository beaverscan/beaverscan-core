# AGENTS.md

> Espejo de `CLAUDE.md` para Codex u otros agentes. Mantener ambos archivos sincronizados.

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
make dev        # Servidor de desarrollo (localhost:3002)
make build      # Build de producción
make lint       # ESLint
make test       # Vitest (parser + analysis)
make check-i18n # Verificar paridad de keys entre locales
make catalog    # Regenerar catálogo de templates desde fixtures
make content    # Regenerar llms.txt y llms-full.txt
make clean      # Limpiar .next y caches
make help       # Listar todos los comandos
```

## Architecture

Stack obligatorio:

- **Next.js 16+** con App Router y `output: "standalone"`.
- **TypeScript estricto** (`strict: true`).
- **Tailwind CSS v4** con `@theme inline` en `globals.css`. Sin `tailwind.config.js`.
- **shadcn/ui** vía `components.json`.
- **next-intl** para i18n con pathnames traducidos.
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
├── catalog/         # Templates de edificios, recipes, goods
│   ├── buildings.json
│   ├── recipes.json
│   ├── goods.json
│   └── index.ts     # Tipos + helpers de lookup
└── analysis/        # Funciones derivadas (puras, sin React)
    ├── production.ts
    ├── drought.ts
    ├── power.ts
    └── postmortem.ts
```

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
