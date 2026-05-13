# Stores

## Why Zustand (not React Context)

React Context re-renders every consumer whenever the context value changes.
For a global that holds a large ParseResult (potentially several MB of world data),
a single status field change would re-render the entire tree of consumers.

Zustand solves this with granular subscriptions: each `useWorldStore((s) => s.x)`
call only re-renders when `x` changes. The `use-world.ts` hook file exposes
purpose-built selectors (`useWorldStatus`, `useWorldResult`, …) so components
subscribe only to the slice they actually need.

Zustand also requires no Provider wrapping. The store is a module-level singleton
initialized lazily on first import. This works correctly in Next.js App Router
because the store is only imported in `"use client"` components; Server Components
never access it.

## Why no persistence

The `.timber` file is parsed client-side and the result lives only in memory.
Persisting `ParseResult` to `localStorage` (via `zustand/middleware/persist`) would:

1. Break the Privacy-First guarantee in PLAN.md §10 — world data would survive
   a page close/reopen without an explicit user choice.
2. Require serialization of `Uint8Array` auxiliaries (thumbnails, etc.) to JSON,
   which is non-trivial and wasteful.

A browser refresh intentionally forces re-upload. This is the desired UX.

## How to use

```ts
// Read status only (re-renders on status change):
import { useWorldStatus } from "@/hooks/use-world";
const status = useWorldStatus();

// Read the full parsed world:
import { useWorldResult } from "@/hooks/use-world";
const result = useWorldResult(); // ParseResult | null

// Fire actions without subscribing to any state:
import { useWorldActions } from "@/hooks/use-world";
const { setParsing, setReady, setError, reset } = useWorldActions();
```

## No Provider required

Unlike React Context, Zustand stores require no `<Provider>` in the component tree.
Import the hook directly anywhere inside a `"use client"` component.
