<!-- intent-skills:start -->
# TanStack Intent - before editing files, run the matching guidance command.
tanstackIntent:
  - id: "@tanstack/cli#add-addons-existing-app"
    run: "bunx @tanstack/intent@latest load @tanstack/cli#add-addons-existing-app"
    for: "Apply integrations to existing projects with tanstack add, including add-on id resolution, dependency chains, option prompts, and .cta.json project metadata preconditions."
  - id: "@tanstack/cli#choose-ecosystem-integrations"
    run: "bunx @tanstack/intent@latest load @tanstack/cli#choose-ecosystem-integrations"
    for: "Map tanstack ecosystem partner metadata to installable add-on ids using tanstack ecosystem --json, tanstack create --list-add-ons --json, and tanstack create --addon-details --json. Covers exclusive categories, provider options, and router-only compatibility constraints."
  - id: "@tanstack/cli#create-app-scaffold"
    run: "bunx @tanstack/intent@latest load @tanstack/cli#create-app-scaffold"
    for: "Scaffold a TanStack app with tanstack create using --framework, --template, --toolchain, --deployment, --add-ons, --blank, and --router-only. Covers flag compatibility, non-interactive defaults, and intent-preserving command construction."
  - id: "@tanstack/cli#maintain-custom-addons-dev-watch"
    run: "bunx @tanstack/intent@latest load @tanstack/cli#maintain-custom-addons-dev-watch"
    for: "Build and iterate custom add-ons/templates with tanstack add-on init, add-on compile, add-on dev, and tanstack create --dev-watch, including sync loop preconditions, watch-path validation, and project metadata constraints."
  - id: "@tanstack/cli#query-docs-library-metadata"
    run: "bunx @tanstack/intent@latest load @tanstack/cli#query-docs-library-metadata"
    for: "Retrieve machine-readable context with tanstack libraries, tanstack doc, tanstack search-docs, tanstack create --list-add-ons --json, and --addon-details for agent-safe discovery and preflight validation."
  - id: "@tanstack/devtools-event-client#devtools-bidirectional"
    run: "bunx @tanstack/intent@latest load @tanstack/devtools-event-client#devtools-bidirectional"
    for: "Two-way event patterns between devtools panel and application. App-to-devtools observation, devtools-to-app commands, time-travel debugging with snapshots and revert. structuredClone for snapshot safety, distinct event suffixes for observation vs commands, serializable payloads only."
  - id: "@tanstack/devtools-event-client#devtools-event-client"
    run: "bunx @tanstack/intent@latest load @tanstack/devtools-event-client#devtools-event-client"
    for: "Create typed EventClient for a library. Define event maps with typed payloads, pluginId auto-prepend namespacing, emit()/on()/onAll()/onAllPluginEvents() API. Connection lifecycle (5 retries, 300ms), event queuing, enabled/disabled state, SSR fallbacks, singleton pattern. Unique pluginId requirement to avoid event collisions."
  - id: "@tanstack/devtools-event-client#devtools-instrumentation"
    run: "bunx @tanstack/intent@latest load @tanstack/devtools-event-client#devtools-instrumentation"
    for: "Analyze library codebase for critical architecture and debugging points, add strategic event emissions. Identify middleware boundaries, state transitions, lifecycle hooks. Consolidate events (1 not 15), debounce high-frequency updates, DRY shared payload fields, guard emit() for production. Transparent server/client event bridging."
  - id: "@tanstack/react-start#lifecycle/migrate-from-nextjs"
    run: "bunx @tanstack/intent@latest load @tanstack/react-start#lifecycle/migrate-from-nextjs"
    for: "Step-by-step migration from Next.js App Router to TanStack Start: route definition conversion, API mapping, server function conversion from Server Actions, middleware conversion, data fetching pattern changes."
  - id: "@tanstack/react-start#react-start"
    run: "bunx @tanstack/intent@latest load @tanstack/react-start#react-start"
    for: "React bindings for TanStack Start: createStart, StartClient, StartServer, React-specific imports, re-exports from @tanstack/react-router, full project setup with React, useServerFn hook."
  - id: "@tanstack/react-start#react-start/server-components"
    run: "bunx @tanstack/intent@latest load @tanstack/react-start#react-start/server-components"
    for: "Implement, review, debug, and refactor TanStack Start React Server Components in React 19 apps. Use when tasks mention @tanstack/react-start/rsc, renderServerComponent, createCompositeComponent, CompositeComponent, renderToReadableStream, createFromReadableStream, createFromFetch, Composite Components, React Flight streams, loader or query owned RSC caching, router.invalidate, structuralSharing: false, selective SSR, stale names like renderRsc or .validator, or migration from Next App Router RSC patterns. Do not use for generic SSR or non-TanStack RSC frameworks except brief comparison."
  - id: "@tanstack/react-table#create-table-hook"
    run: "bunx @tanstack/intent@latest load @tanstack/react-table#create-table-hook"
    for: "Build reusable React table infrastructure with createTableHook, useAppTable, createAppColumnHelper, shared features/defaults, component registries, AppTable/AppCell/AppHeader wrappers, and typed context hooks. Load for recurring application table conventions, scoped contexts, HMR cycles, or table prop drilling."
  - id: "@tanstack/react-table#getting-started"
    run: "bunx @tanstack/intent@latest load @tanstack/react-table#getting-started"
    for: "Create and render a TanStack React Table v9 table with useTable, tableFeatures, stable data and columns, row/header models, and table.FlexRender. Load for a first React table, headless rendering, or when v8 useReactTable examples are producing the wrong setup."
  - id: "@tanstack/react-table#migrate-v8-to-v9"
    run: "bunx @tanstack/intent@latest load @tanstack/react-table#migrate-v8-to-v9"
    for: "Perform a complete @tanstack/react-table v8-to-v9 migration: hook and feature architecture, row-model slots, React state and subscriptions, rendering, composable tables, type helpers, and every shared API rename and semantic change. Use for migration plans, implementation, or audits. Treat useLegacyTable only as a deprecated temporary bridge."
  - id: "@tanstack/react-table#table-state"
    run: "bunx @tanstack/intent@latest load @tanstack/react-table#table-state"
    for: "Read, select, subscribe to, and control React Table v9 state with useTable selectors, table.state, table.Subscribe, table.atoms, table.store, and external TanStack Store atoms. Load for controlled state, render performance, or React Compiler builder-method subscription problems."
  - id: "@tanstack/react-table#with-tanstack-query"
    run: "bunx @tanstack/intent@latest load @tanstack/react-table#with-tanstack-query"
    for: "Compose React Table v9 with TanStack Query for server filtering, sorting, pagination, and infinite data. Load for query-key table state, manual* processing boundaries, server rowCount, keepPreviousData, or avoiding duplicated query-result state."
  - id: "@tanstack/react-table#with-tanstack-virtual"
    run: "bunx @tanstack/intent@latest load @tanstack/react-table#with-tanstack-virtual"
    for: "Virtualize final React Table row or column models with TanStack Virtual. Load for useVirtualizer counts, scroll elements, stable keys, data-index measurement, dynamic heights, sticky headers/columns, grid/flex geometry, or infinite fetching; Virtual is renderer composition, not a Table feature."
  - id: "@tanstack/router-core#router-core"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core"
    for: "Framework-agnostic core concepts for TanStack Router: route trees, createRouter, createRoute, createRootRoute, createRootRouteWithContext, addChildren, Register type declaration, route matching, route sorting, file naming conventions. Entry point for all router skills."
  - id: "@tanstack/router-core#router-core/auth-and-guards"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/auth-and-guards"
    for: "Route protection with beforeLoad, redirect()/throw redirect(), isRedirect helper, authenticated layout routes (_authenticated), non-redirect auth (inline login), RBAC with roles and permissions, auth provider integration (Auth0, Clerk, Supabase), router context for auth state."
  - id: "@tanstack/router-core#router-core/code-splitting"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/code-splitting"
    for: "Automatic code splitting (autoCodeSplitting), .lazy.tsx convention, createLazyFileRoute, createLazyRoute, lazyRouteComponent, getRouteApi for typed hooks in split files, codeSplitGroupings per-route override, splitBehavior programmatic config, critical vs non-critical properties."
  - id: "@tanstack/router-core#router-core/data-loading"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/data-loading"
    for: "Route loader option, loaderDeps for cache keys, staleTime/gcTime/ defaultPreloadStaleTime SWR caching, pendingComponent/pendingMs/ pendingMinMs, errorComponent/onError/onCatch, beforeLoad, router context and createRootRouteWithContext DI pattern, router.invalidate, Await component, deferred data loading with unawaited promises."
  - id: "@tanstack/router-core#router-core/navigation"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/navigation"
    for: "Link component, useNavigate, Navigate component, router.navigate, ToOptions/NavigateOptions/LinkOptions, from/to relative navigation, activeOptions/activeProps, preloading (intent/viewport/render), preloadDelay, navigation blocking (useBlocker, Block), createLink, linkOptions helper, scroll restoration, MatchRoute."
  - id: "@tanstack/router-core#router-core/not-found-and-errors"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/not-found-and-errors"
    for: "notFound() function, notFoundComponent, defaultNotFoundComponent, notFoundMode (fuzzy/root), errorComponent, CatchBoundary, CatchNotFound, isNotFound, NotFoundRoute (deprecated), route masking (mask option, createRouteMask, unmaskOnReload)."
  - id: "@tanstack/router-core#router-core/path-params"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/path-params"
    for: "Dynamic path segments ($paramName), splat routes ($ / _splat), optional params ({-$paramName}), prefix/suffix patterns ({$param}.ext), useParams, params.parse/stringify, pathParamsAllowedCharacters, i18n locale patterns."
  - id: "@tanstack/router-core#router-core/search-params"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/search-params"
    for: "validateSearch, search param validation with Zod/Valibot/ArkType adapters, fallback(), search middlewares (retainSearchParams, stripSearchParams), custom serialization (parseSearch, stringifySearch), search param inheritance, loaderDeps for cache keys, reading and writing search params."
  - id: "@tanstack/router-core#router-core/ssr"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/ssr"
    for: "Non-streaming and streaming SSR, RouterClient/RouterServer, renderRouterToString/renderRouterToStream, createRequestHandler, defaultRenderHandler/defaultStreamHandler, HeadContent/Scripts components, head route option (meta/links/styles/scripts), ScriptOnce, automatic loader dehydration/hydration, memory history on server, data serialization, document head management."
  - id: "@tanstack/router-core#router-core/type-safety"
    run: "bunx @tanstack/intent@latest load @tanstack/router-core#router-core/type-safety"
    for: "Full type inference philosophy (never cast, never annotate inferred values), Register module declaration, from narrowing on hooks and Link, strict:false for shared components, getRouteApi for code-split typed access, addChildren with object syntax for TS perf, LinkProps and ValidateLinkOptions type utilities, as const satisfies pattern."
  - id: "@tanstack/router-plugin#router-plugin"
    run: "bunx @tanstack/intent@latest load @tanstack/router-plugin#router-plugin"
    for: "TanStack Router bundler plugin for route generation and automatic code splitting. Supports Vite, Webpack, Rspack, and esbuild. Configures autoCodeSplitting, routesDirectory, target framework, and code split groupings."
  - id: "@tanstack/start-client-core#start-core"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core"
    for: "Core overview for TanStack Start: tanstackStart() Vite plugin, getRouter() factory, root route document shell (HeadContent, Scripts, Outlet), client/server entry points, routeTree.gen.ts, tsconfig configuration. Entry point for all Start skills."
  - id: "@tanstack/start-client-core#start-core/auth-server-primitives"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core/auth-server-primitives"
    for: "Server-side authentication primitives for TanStack Start: session cookies (HttpOnly, Secure, SameSite, __Host- prefix), session read/issue/destroy via createServerFn and middleware, OAuth authorization-code flow with state and PKCE, password-reset enumeration defense, CSRF for non-GET RPCs, rate limiting auth endpoints, session rotation on privilege change. Pairs with router-core/auth-and-guards for the routing side."
  - id: "@tanstack/start-client-core#start-core/deployment"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core/deployment"
    for: "Deploy to Cloudflare Workers, Netlify, Vercel, Node.js/Docker, Bun, Railway. Selective SSR (ssr option per route), SPA mode, static prerendering, ISR with Cache-Control headers, SEO and head management."
  - id: "@tanstack/start-client-core#start-core/execution-model"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core/execution-model"
    for: "Isomorphic-by-default principle, environment boundary functions (createServerFn, createServerOnlyFn, createClientOnlyFn, createIsomorphicFn), ClientOnly component, useHydrated hook, import protection, dead code elimination, environment variable safety (VITE_ prefix, process.env)."
  - id: "@tanstack/start-client-core#start-core/middleware"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core/middleware"
    for: "createMiddleware, request middleware (.server only), server function middleware (.client + .server), context passing via next({ context }), sendContext for client-server transfer, global middleware via createStart in src/start.ts, middleware factories, method order enforcement, fetch override precedence."
  - id: "@tanstack/start-client-core#start-core/server-functions"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core/server-functions"
    for: "createServerFn (GET/POST), validator (Zod or function), useServerFn hook, server context utilities (getRequest, getRequestHeader, setResponseHeader, setResponseStatus), error handling (throw errors, redirect, notFound), streaming, FormData handling, file organization (.functions.ts, .server.ts)."
  - id: "@tanstack/start-client-core#start-core/server-routes"
    run: "bunx @tanstack/intent@latest load @tanstack/start-client-core#start-core/server-routes"
    for: "Server-side API endpoints using the server property on createFileRoute, HTTP method handlers (GET, POST, PUT, DELETE), createHandlers for per-handler middleware, handler context (request, params, context), request body parsing, response helpers, file naming for API routes."
  - id: "@tanstack/start-server-core#start-server-core"
    run: "bunx @tanstack/intent@latest load @tanstack/start-server-core#start-server-core"
    for: "Server-side runtime for TanStack Start: createStartHandler, request/response utilities (getRequest, setResponseHeader, setCookie, getCookie, useSession), three-phase request handling, AsyncLocalStorage context."
  - id: "@tanstack/table-core#aggregation"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#aggregation"
    for: "Aggregate TanStack Table columns independently of grouping, including grand totals, caller-selected row totals, multiple keyed aggregations, custom context-based definitions, grouped merges, manual values, and worker constraints."
  - id: "@tanstack/table-core#api-not-found"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#api-not-found"
    for: "Diagnose missing TanStack Table v9 exports, options, state slices, and instance methods. Load before inventing an API when code sees a type error, undefined feature method, absent object key, adapter mismatch, or v8-shaped example."
  - id: "@tanstack/table-core#cell-selection"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#cell-selection"
    for: "Select, add, and subtract rectangular cell ranges with cellSelectionFeature: ordered include/exclude operations keyed by row and column id, modifier dragging, final positive bounds, selection edges, render-order resolution under pinning, and autoResetCellSelection. Load for spreadsheet-style selection, “select all except” behavior, unexpected range changes after sorting or reordering, drag performance, or copy-to-clipboard."
  - id: "@tanstack/table-core#cell-spanning"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#cell-spanning"
    for: "Merge adjacent body cells with cellSpanningFeature: value-based rowSpan opt-in per column via spanRows, per-row colSpan via spanColumns, and the covered-cell convention where a span of 0 means skip the cell. Load for merged data grids, spans that disappear after sorting or paginating, ragged table rows, or a cell that unexpectedly merges down the whole tbody."
  - id: "@tanstack/table-core#client-vs-server"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#client-vs-server"
    for: "Choose client or server ownership for filtering, grouping, sorting, expanding, and pagination in TanStack Table v9. Load for manual* flags, mixed pipelines, server counts, or deciding which dataset each row-model stage receives."
  - id: "@tanstack/table-core#column-faceting"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-faceting"
    for: "Build faceted filter UIs with columnFacetingFeature, facetedRowModel, facetedUniqueValues, and facetedMinMaxValues. Load for facet counts, numeric ranges, own-filter exclusion, or server-page facet completeness."
  - id: "@tanstack/table-core#column-filtering"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-filtering"
    for: "Filter columns with columnFilteringFeature, filteredRowModel, filterFns, filterMeta, nested-row direction, and manualFiltering. Load for accessor compatibility, controlled filter updaters, fuzzy metadata, or client/server ownership."
  - id: "@tanstack/table-core#column-ordering"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-ordering"
    for: "Control TanStack Table v9 leaf columnOrder with stable IDs while accounting for pinning regions, visibility, and groupedColumnMode precedence. Load for drag-and-drop columns or rendered order that differs from state."
  - id: "@tanstack/table-core#column-pinning"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-pinning"
    for: "Pin columns into logical start, center, and end regions with columnPinningFeature and renderer-owned sticky CSS. Load for RTL offsets, z-index, backgrounds, overflow, widths, gaps, or overlaps."
  - id: "@tanstack/table-core#column-resizing"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-resizing"
    for: "Wire columnResizingFeature, header.getResizeHandler, resize mode and direction, pointer or touch events, and performant CSS-variable updates. Load when resize state changes but widths do not, or large tables resize slowly."
  - id: "@tanstack/table-core#column-sizing"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-sizing"
    for: "Use columnSizingFeature numeric size, minSize, maxSize, getSize, getStart, getAfter, and total-size APIs in table, grid, or flex CSS. Load for auto or percentage misconceptions and sizing/pinning layout mismatch."
  - id: "@tanstack/table-core#column-visibility"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#column-visibility"
    for: "Hide columns with columnVisibilityFeature while rendering visibility-aware header, column, and cell collections. Load when hidden columns remain in the DOM, false-versus-absent state is confused, or enableHiding is misunderstood."
  - id: "@tanstack/table-core#core"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#core"
    for: "Use TanStack Table v9 as a headless data-grid state and row-processing engine. Load for first-table architecture, stable data and columns, row numbering with getDisplayIndex, semantic rendering, framework adapter choice, or deciding what Table owns versus the renderer."
  - id: "@tanstack/table-core#custom-features"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#custom-features"
    for: "Author a TanStack Table v9 feature plugin across every FeatureMap and API installation surface: state, options, column definitions, table, column, row, cell, header, row-model functions/caches, defaults, prototypes, and table/row/column instance data lifecycles. Load for initTableInstanceData, resetTableInstanceData, constructTableAPIs, or reusable behavior not covered by built-ins, meta, or option composition."
  - id: "@tanstack/table-core#expanding"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#expanding"
    for: "Expand hierarchical subrows or custom detail panels with rowExpandingFeature, expandedRowModel, getSubRows, getRowCanExpand, manualExpanding, and paginateExpandedRows. Load when expansion state changes but no UI appears."
  - id: "@tanstack/table-core#global-filtering"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#global-filtering"
    for: "Apply globalFilter across eligible columns with globalFilteringFeature, columnFilteringFeature, filteredRowModel, globalFilterFn, and manual server filtering. Load when columns unexpectedly participate or a global filter changes state without changing rows."
  - id: "@tanstack/table-core#grouping"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#grouping"
    for: "Group rows with columnGroupingFeature, groupedRowModel, groupedColumnMode, and manualGrouping. Load for grouped or placeholder cells and grouping interactions with expansion or pagination."
  - id: "@tanstack/table-core#migrate-v8-to-v9"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#migrate-v8-to-v9"
    for: "Perform a complete TanStack Table v8-to-v9 migration audit: feature registration, row-model and function-registry slots, state/store changes, prototype methods, column pinning and resizing renames, sorting and selection semantics, removed internals, helpers, meta typing, and generic changes. Load this shared inventory before the installed framework adapter's migration skill."
  - id: "@tanstack/table-core#pagination"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#pagination"
    for: "Paginate with rowPaginationFeature and paginatedRowModel or manualPagination. Load for pageIndex/pageSize state, rowCount/pageCount, unknown next-page limits, already-paginated server data, or autoResetPageIndex surprises."
  - id: "@tanstack/table-core#row-pinning"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#row-pinning"
    for: "Pin stable row IDs into top, center, and bottom collections with rowPinningFeature and keepPinnedRows. Load for filtering/pagination visibility, explicit region rendering, or renderer-owned sticky CSS."
  - id: "@tanstack/table-core#row-selection"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#row-selection"
    for: "Maintain rowSelection ID state with stable getRowId, single, multi, subrow, and Shift-range rules, selected row models, handler anchors, and manual-pagination semantics. Load when implementing getToggleSelectedHandler, enableRowRangeSelection, selectChildren, deselectParents, or selected IDs that outlive loaded Row objects."
  - id: "@tanstack/table-core#sorting"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#sorting"
    for: "Sort with rowSortingFeature, sortedRowModel, sortFns, multi-sort and removal options, sortUndefined, and manualSorting. Load for comparator direction, incoming server order, or product-specific sorting cycles."
  - id: "@tanstack/table-core#table-features"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#table-features"
    for: "Register TanStack Table v9 tableFeatures, feature plugins, create*RowModel factories, and function registries in prerequisite order. Load when an option, state slice, or instance API is missing, or when choosing explicit features versus stockFeatures."
  - id: "@tanstack/table-core#typescript"
    run: "bunx @tanstack/intent@latest load @tanstack/table-core#typescript"
    for: "Preserve TanStack Table v9 inference with createColumnHelper, columns(), tableOptions, tableFeatures, and metaHelper. Load for ColumnDef errors, reusable tables, typed meta, named registries, or unnecessary manual feature generics."
  - id: "@tanstack/virtual-file-routes#virtual-file-routes"
    run: "bunx @tanstack/intent@latest load @tanstack/virtual-file-routes#virtual-file-routes"
    for: "Programmatic route tree building as an alternative to filesystem conventions: rootRoute, index, route, layout, physical, defineVirtualSubtreeConfig. Use with TanStack Router plugin's virtualRouteConfig option."
<!-- intent-skills:end -->

# AGENTS.md

This file is for coding agents working in this repository. If you are consuming exported roster JSON for tactical analysis, read `PROJECT_CONTEXT.md` instead.

## Agent Operating Principles

- Ask clarifying questions when requirements are ambiguous.
- Prefer the simplest working solution before adding abstraction.
- Do not modify unrelated files or refactor outside the requested scope.
- Clearly state uncertainty, assumptions, and tradeoffs.
- Read existing code and docs before making changes.
- Verify changes with tests, linting, or type checks when available.
- Do not claim success unless verification actually ran.
- Minimize surprise: explain destructive, broad, or irreversible changes before doing them.

## Project Overview

- TanStack Start app for managing Granblue Fantasy roster data.
- TanStack Table v9 and TanStack Form are integrated into selected typed data and editing surfaces.
- Tracks characters, weapons, summons, grids, teams, and recurring tasks.
- Uses a Bun home-server Wiki agent for Cargo retrieval and authenticated API
  imports; the browser sync tool remains available during Phase 1 qualification.
- Keeps registry rows separate from user-owned copy state.
- Exports AI-ready JSON from `/api/export/roster` and the Export page.
- Provides full database backup and destructive restore flows.
- Runs as a Cloudflare Worker with D1/SQLite through Alchemy v2 and local Alchemy state.
- Uses DaisyUI and Tailwind for the UI and keeps SSR enabled by default.
- Uses the repository-local TanStack CLI and TanStack Intent as opt-in tooling; the CLI must not scaffold over this application.

## Tech Stack

- TypeScript 7.1.2; `bun run check` uses the pinned `tsc --noEmit` compiler
- React 19, TanStack Start, and TanStack Router
- Bun 1.5.0 for package management, scripts, native lint, and tests
- Prettier 3.10.3 for formatting
- Cloudflare Workers, Cloudflare D1, Alchemy, and Wrangler
- Drizzle ORM and Drizzle Kit
- Tailwind CSS 4 and DaisyUI 5
- Playwright for end-to-end checks
- Vite 8.4.6 for builds and local UI development
- Node.js 24.19.0 via mise for the Vite/Wrangler toolchain

## Repository Structure

- `app/routes/` contains pages and API routes. Keep route handlers thin and contract-preserving.
- `app/lib/` contains shared services, validation, sync helpers, and HTTP response helpers.
- `app/lib/components/` contains reusable UI components.
- `app/lib/components/data-table.tsx` is the thin shared TanStack Table renderer; `form-fields.tsx` contains shared TanStack Form error/hint composition.
- `schema.ts` is the authoritative Drizzle schema; the active runtime imports the identical `app/db/schema.ts` copy.
- `alchemy.run.ts` defines Alchemy stages, the adopted production D1 resource, and Worker bindings.
- `migrations/` contains generated SQL migrations. Do not edit them casually.
- `tests/` contains Bun unit/integration tests, fixtures, and Playwright smoke tests.
- `docs/` contains API, setup, UI, and contribution guidance.
- `ARCHITECTURE.md` and `PROJECT_CONTEXT.md` contain higher-level project decisions and onboarding context.
- `start-dev.sh` is the deterministic dev launcher for the local stack.
- `alchemy.run.ts` defines the deployment stages, Worker, Website, and bindings; `wrangler.toml` is retained only for compatibility with direct local tooling.
- `dist/`, `.wrangler/`, `playwright-report/`, `test-results/`, and `wrangler-state/` are generated or local-state directories and should not be edited casually.
- `skills/` contains agent sub-skills for drizzle, API, auth, backup, local-tooling, and dependency-maintenance patterns.
- `specs/` contains feature specs for the spec-driven workflow.

## Common Commands

Verified commands only:

- Install dependencies: `bun ci`
- Start the full local stack: `./start-dev.sh up`
- Stop the local stack: `./start-dev.sh down`
- Check local stack status: `./start-dev.sh status`
- Restart and clear build caches (preserves Alchemy/D1 state; `reset` and `rebuild` are aliases): `./start-dev.sh reset`
- Start the Vite dev server: `bun run dev`
- Start the Alchemy Worker dev flow: `node ./node_modules/alchemy/bin/cli.js dev --stage local --env-file .env`
- Build for production: `bun run build`
- Typecheck the TanStack Start app: `bun run check`
- Run native Bun lint: `bun run lint`
- Enforce the pinned lint diagnostic baseline: `bun run lint:baseline`
- Run optional type-aware lint: `bun run lint:type-aware`
- Apply safe native lint fixes: `bun run lint:fix`
- Format all supported files: `bun run format`
- Check all supported files: `bun run format:check`
- Check the CI-qualified formatting scope: `bun run format:check:scope`
- Run unit and integration tests: `bun run test`
- Run recurring-period tests: `bun run test:periods`
- Run Playwright smoke tests: `bun run test:e2e`
- Run the explicit real-cloud lifecycle suite: `bun run test:cloud` (creates and destroys a uniquely named Cloudflare Worker and D1 database; never part of `bun run test` or `test:e2e`)
- Run Playwright headed: `bun run test:e2e:headed`
- Run Playwright UI mode: `bun run test:e2e:ui`
- Open the Playwright report: `bun run test:e2e:report`
- Generate Drizzle migrations: `bun run db:generate`
- Apply migrations locally: `bun run db:migrate:local`
- Read-only production D1 migration preflight: `bun run db:migrate:prod -- --target-id <configured-production-d1-id>`
- Apply one reviewed future production migration only after backup/recovery verification: append `--apply` to the preflight command and complete its exact interactive confirmation
- Release/deploy runbook: `docs/RELEASE_CHECKLIST.md`
- Production infrastructure is managed by Alchemy v2; run a plan preview and obtain explicit confirmation before `bun alchemy deploy`.
- Cloud integration tests use `@alchemy.run/test/Bun` with strict `alchemy-test-*`, `ci-*`, or `pr-*-*` stages. They use Alchemy for lifecycle; direct Wrangler is inspection/operations tooling only.
- Start via the script alias: `bun run start`
- Preview with Wrangler local mode: `bun run preview`
- Whitespace check before finishing: `git diff --check`

The CI formatting gate currently checks only the explicit toolchain scope. Do not run the full `format` command against unrelated dirty work.

## TanStack Integration Guidance

- Use `@tanstack/react-table` v9 through `useTable`, `tableFeatures`, and typed `createColumnHelper().columns()` definitions. Table is headless: keep semantic markup, DaisyUI/Base UI styling, mobile overflow handling, and accessible sort controls in the application renderer.
- Table and form usage covers characters registry, admin setup-guide inventory, weapons and summons rosters, weapon grids, teams, recurring tasks, sync-tool, backup, and authentication workflows. Preserve semantic markup, Base UI styling, mobile overflow handling, and accessible controls in application renderers.
- Use `@tanstack/react-form` through `useForm`, `form.Field`, and `form.Subscribe` for non-trivial editable state. Client validators improve feedback only; existing API/service validation and server-side `users.role` authorization remain authoritative.
- Profile and setup-guide editor forms use the shared field error/hint components. Preserve label association, `aria-describedby`, server error handling, existing API contracts, and authenticated user scoping.
- `bun run tanstack -- --help` and `bun run tanstack:search-docs` are for repository-aware CLI discovery. Do not run `tanstack create` or add-ons against this existing project without a disposable-copy review; no starter/demo output belongs here.
- `bun run intent:list` discovers the installed local Intent catalog. The package allowlist is `@tanstack/*`; load only the matching Table/Start guidance before editing those subsystems. React Form currently has no packaged Intent skill, so use its installed declarations and official documentation.
- Runtime theme selection is intentionally dark-only for this cycle. Keep the disabled light/Skyfall CSS available for future redesign, but do not reintroduce a theme toggle or allow persisted values to reactivate it.

## Validation Guidance

- Zod is the active application validation standard. Reuse schemas under `app/lib/validation/` for API, service, import, export, and form contracts where applicable.
- Server-side parsing, service rules, authenticated user scoping, and `users.role` authorization remain authoritative; TanStack Form validation is client feedback only.
- Valibot is not a direct application dependency. Tooling may retain a transitive Valibot copy, but do not reintroduce it or remove it with broad lockfile overrides.

## Optional Local Agent Tooling

- Portless and agent-browser are optional global workstation tools, not repository dependencies.
- Use the separate Node.js 24 toolchain documented in `docs/SETUP.md`; do not change the repository Node baseline or update npm globally for these tools.
- Keep `./start-dev.sh` and `http://localhost:3000` as the supported fallback.
- With the stack running, `portless alias gbf-account-manager 3000` exposes the same Alchemy/workerd app at `https://gbf-account-manager.localhost`.
- Basic agent-browser flow: `open`, `snapshot -i`, interact with current refs, re-snapshot after navigation, write screenshots under `/tmp`, then `close`.
- Do not persist browser profiles, credentials, tokens, PINs, cookies, roster data, or screenshots in the repository.
- Do not commit native executables, downloaded browser binaries, Portless state, or browser session artifacts.

## Coding Standards

- Preserve API and export contracts unless the change explicitly requires a contract update.
- Use `apiOk` and `apiError` from `app/lib/api-response.ts` for new API endpoints.
- Use documented `ErrorCode` values from `docs/API.md`.
- Keep timestamps as Unix millisecond integers.
- Treat registry rows as canonical metadata and copy tables as authoritative user state.
- Preserve variant-aware character identity, including names such as `Alexiel (Grand)` and `Alexiel (Summer)`.
- Keep Highlander checks opt-in and evaluate duplicate weapons only from basic and extra grid slots.
- Keep Mainhand distinct from regular weapon slots.
- For AI export interpretation, if `summary.payload_stats.all_characters_level_zero` is true, treat character level and awakening fields as unpopulated data gaps.
- For AI grid interpretation, treat null `key_skill_2` or `key_skill_3` on Dark Opus, Ultima, or Draconic weapons as priority-fix signals.
- Prefer TanStack Start SSR loaders for initial page data.
- Avoid client-only fetches for required initial content.
- Use DaisyUI semantic tokens and theme classes instead of hardcoded color utilities.
- Keep accessible labels, focus states, and semantic controls in UI work.
- Match existing import paths and module boundaries: route code in `app/routes`, shared logic in `app/lib`, database code in `app/db`, and runtime bindings through `app/env.ts`/`app/lib/runtime.ts`.
- Keep formatting local to the edited file; do not reformat unrelated files.
- Use `console.error` for unexpected failures only; avoid adding noisy logging.
- Tests in `tests/` should remain focused and deterministic; live HTTP tests should be gated when they depend on a running server.

## Agent Workflow

1. Read `SKILL.md` first, then load the relevant sub-skill for the task.
2. Read the relevant docs and source files.
3. Make the smallest safe change.
4. Update or add tests when behavior changes.
5. Run the most relevant verification command.
6. Summarize files changed, reasoning, and verification results.

## Boundaries

Do not do these without explicit permission:

- Broad refactors
- Dependency upgrades
- Database schema changes
- Deleting files
- Changing public APIs or export contracts
- Modifying generated files
- Changing security, auth, or payment logic
- Rewriting formatting across unrelated files
- Introducing Node-only runtime APIs in Cloudflare runtime code
- Editing local generated state under `wrangler-state/`, `dist/`, `.wrangler/`, `playwright-report/`, or `test-results/` unless the task is specifically about those artifacts

## Decision Memory

- `SKILL.md` and `skills/` are the committed sources of truth for repo stack patterns, coding conventions, and known pitfalls. Cloudflare-specific skills may be available from local `.agents/skills/` or an installed plugin, but those are optional local agent-tooling artifacts rather than required repo state. Load `skills/local-tooling.md` for Portless, agent-browser, dev-server, browser, or local-host tasks, and `skills/dependency-maintenance.md` for package, lockfile, Node/Bun/npm, or audit tasks.
- This agent uses registered Cloudflare MCP servers (defined in `mcp_config.json`: `cloudflare`, `cloudflare-docs`, `cloudflare-bindings`, `cloudflare-builds`, `cloudflare-observability`) for platform operations, docs retrieval, and build/deploy actions.

- `specs/` contains feature specs. Write a spec and wait for confirmation
  before implementing new features.
- `MEMORY.md` is the concise durable decision log for this repo.
- `PROJECT_CONTEXT.md` is the compact onboarding and maintenance pack.
- `ARCHITECTURE.md` records the system design and historical implementation choices.
- `docs/API.md` is the source of truth for API contracts and error codes.
- `docs/UI_ENGINEERING_GUIDELINES.md` is the source of truth for UI conventions; active UI code is TanStack Start/React under `app/`.
- When these docs disagree with current source, trust the current source and update the docs in the same patch if the change is intentional.

## Known Issues and Error Patterns

- Home-server GBF Wiki requests can receive 403 or Cloudflare challenges. Stop without changing identity, routing through a proxy, or otherwise bypassing upstream access controls.
- `D1 binding "DB" is not configured` usually means the Cloudflare binding or local dev stack is misconfigured.
- `GRID_LINKED` means a grid is still linked to a team and cannot be deleted yet.
- Live API and Playwright tests may require `BASE_URL` or a running dev server.
- The default two-worker Playwright run can contend on shared local D1 during the disposable cookie-login proof; reproduce serially with `bunx playwright test --workers=1` while investigating.
- Stale build output or unexpected 404s after source edits usually mean `dist/` needs a fresh `bun run build`.
- If a new recurring failure appears, record it in `ERRORS.md`.

## When to Ask First

Stop and ask before proceeding when:

- Requirements are unclear or multiple implementations are plausible.
- The requested change is destructive or hard to reverse.
- The task touches security-sensitive logic.
- Required environment variables, credentials, or bindings are missing.
- Tests fail in a way that appears unrelated to the change.
- A requested behavior conflicts with existing docs or contracts.
- A database migration or public API change is needed but not explicitly requested.

## Task Classification

Before editing any files, classify the task as one of:

- UI/mobile/accessibility change
- Export/prompt behavior change
- API/server route change
- Schema/migration change
- Auth/session/security change
- Backup/restore change
- Documentation-only change
- Test-only change

Load the matching skill or doc before editing. If a task spans multiple categories, follow the strictest workflow among them.

## Export and Prompt Workflow Rules

- Preserve `/api/export/roster` JSON shape unless a contract change is explicitly approved.
- Prompt UI changes should prefer client-side transformation unless backend export changes are required.
- Full detail prompt mode must preserve existing behavior.
- Compact, fast names-only, and characters-only prompt modes must include limitation warnings when readiness/copy data is omitted.
- Downloaded prompt content must exactly match the generated prompt shown to the user.
- Changing prompt inputs, detail level, question, scope, or export options must mark generated prompt output as stale.
- Do not cache, persist, or log generated private roster/export prompts.

## Mobile and UI Rules

- Treat `< 768px` as mobile.
- Use single-column layouts on mobile unless comparison requires horizontal scrolling.
- Action groups should stack full-width on mobile.
- Avoid accidental page-level horizontal overflow.
- Tables must use safe overflow wrappers or mobile card/list alternatives.
- Tap targets for primary controls should be comfortable on touch devices.
- Icon-only buttons must have accessible names.
- Use daisyUI semantic classes and theme-safe Tailwind utilities.
- Do not add hardcoded color utilities or px font-size typography.

## Git Hygiene

- Do not commit unless explicitly asked.
- When committing, stage only files related to the approved task.
- Do not include generated artifacts, reports, local state, or unrelated formatting changes.
- Use concise conventional commit messages when possible:
  - `feat: ...`
  - `fix: ...`
  - `docs: ...`
  - `test: ...`
  - `refactor: ...`
- Before committing, run `git diff --check`.

## Required Final Report Format

For implementation tasks, end your response with:

### Files Changed

### Summary

### Behavior Changes

### Tests Added or Updated

### Documentation Impact

### Verification Results

### Remaining Gaps

Do not claim a verification command passed unless it actually ran. If a command was skipped, unavailable, or failed for unrelated reasons, say so explicitly.

## Tooling Failure Policy

- If optional MCP tooling is unavailable, continue with local repo verification when possible.
- Clearly report optional tool failures separately from required verification failures.
- Do not treat optional remote tool failure as implementation failure if local checks pass.
- Do not claim MCP-based fixes were applied unless the tool actually completed.

## Spec Lifecycle

For new features or behavior changes:

1. Create or update a spec under `specs/`.
2. Stop and ask for confirmation.
3. Do not edit source files until confirmed.
4. After implementation, update the spec if behavior changed during implementation.
5. Commit specs separately only when asked.

Small documentation-only fixes and narrow bug fixes may skip a new spec only when the user explicitly asks for direct implementation.
