# UI Engineering Guidelines

Detailed frontend guidance for this TanStack Start/React project. For project-wide rules see `PROJECT_CONTEXT.md`. For coding agent instructions see `AGENTS.md`.

## TanStack Start Performance

- Keep SSR enabled by default. Do not add `export const ssr = false` without a documented reason.
- Use TanStack Router route loaders for data required during initial page render.
- Avoid fetching required page data in browser-only effects. Client-only fetches skip SSR, causing blank flashes and waterfalls.
- Avoid client/server waterfalls: do not chain sequential fetches when the data can be loaded in parallel (e.g. use `Promise.all` or multiple loader requests).
- Use dynamic `import(...)` only for non-critical or conditional code paths (e.g. modals, analytics, heavy editors). Critical page content must be statically imported.
- Minimize third-party browser scripts. Prefer server-side analytics (Cloudflare Web Analytics) over client-side JavaScript trackers.
- Validate production behavior with `bun run build` and preview workflows, not only dev mode. Dev mode uses unbundled ESM and can mask real performance issues.

## Images

- Use meaningful `alt` text that describes the image content for screen readers.
- Use empty `alt=""` only for purely decorative images that add no information.
- Prefer validated registry image URLs and explicit dimensions for important roster imagery.
- Use responsive image `sizes` where appropriate for images that span large portions of the viewport (e.g. hero images).
- Do not use build-time local image optimization for remote, database, or CMS images — those cannot be processed at build time.
- For LCP (Largest Contentful Paint) images, set `fetchpriority="high"` and avoid `loading="lazy"`.
- Always provide `width` and `height` attributes (or CSS equivalents) to prevent layout shift.

## Icons

- Use the existing `lucide-react` icon components and keep decorative icons `aria-hidden`.
- Avoid adding a competing icon component library without a concrete need.
- Ensure all icon-only buttons and controls have an accessible name via `aria-label`, `aria-labelledby`, or visually hidden text.

## Accessibility

- Use semantic HTML elements (`<button>`, `<a>`, `<nav>`, `<main>`, `<table>`, `<label>`, etc.) instead of generic `<div>` or `<span>` with click handlers.
- Keep focus indicators visible. Do not suppress `:focus-visible` outlines without providing an equivalent visual indicator.
- Ensure full keyboard usability: all interactive elements must be reachable and operable via keyboard.
- Use `<label>` elements for all form controls. Associate labels explicitly via `for`/`id` or by nesting.
- Show clear, visible form error states. Do not rely on color alone to communicate errors.
- Do not use unnecessary `autofocus`. It can disorient screen reader users, especially during client-side navigation.
- Add unique, descriptive route head metadata on every meaningful route. TanStack Start uses route head configuration for document titles and announcements.

## SEO

- Keep SSR enabled for all pages. SSR is the default and should not be disabled.
- Add unique `<title>` and `<meta name="description">` through TanStack Router route head configuration for every meaningful route.
- Avoid duplicate URL patterns. TanStack Router should expose one canonical route for each page — do not create routes that produce duplicate canonical URLs.
- Add sitemap support only for public, indexable pages. This project indexes
  `/landing`, `/welcome`, `/login`, `/gbf/*`, and public share pages.
- Do not expose private roster/account-management pages for SEO.

## Semantic tokens and Tailwind

- Use Tailwind CSS 4.x conventions and the shared semantic tokens defined in
  `app/styles/app.css`. The repository retains familiar component class names
  such as `btn`, `card`, `input`, and `table`, but their active styling is owned
  by the application stylesheet and Base UI primitives.

- Prefer the shared semantic component classes and theme tokens (`base-100`,
  `base-200`, `base-300`, `base-content`, `primary`, `secondary`, `accent`,
  `neutral`, `info`, `success`, `warning`, `error`) over raw Tailwind color utilities.
- **Avoid hardcoded color utilities** such as `bg-red-500`, `text-slate-700`, `border-blue-400`, `bg-white`, `text-gray-900`. These bypass the application's semantic tokens.
- **Avoid unnecessary `dark:*` modifiers.** The application uses semantic tokens and a dark-only runtime policy. Manual `dark:` overrides are only acceptable for edge cases that the shared tokens cannot express.
- Preserve readability in the active dark runtime theme. The retained light/Skyfall
  theme source is inactive until a future redesign; verify dark SSR output,
  hydration, and no-flash startup behavior.
- Use Tailwind utilities for layout (`flex`, `grid`), spacing (`p-*`, `m-*`, `gap-*`), and responsive design (`sm:`, `md:`, `lg:`).
- Treat `< 768px` as the primary mobile breakpoint: keep filter panels and forms single-column first, stack page-header actions full-width, and only restore denser rows when controls remain comfortable to tap.
- Avoid custom CSS unless Tailwind or the shared primitives cannot express the design cleanly. If custom CSS is necessary, scope it tightly.
- Avoid `!` (important) utility overrides unless there is no cleaner option. Important overrides make future maintenance harder.

## Project-Specific Constraints

- **Cloudflare Pages/D1 compatibility is non-negotiable.** All runtime code must work in the Cloudflare Workers environment.
- **Do not introduce Node-only runtime APIs** such as `fs`, `path`, `crypto` (Node version), `Buffer`, `process`, or `child_process`. Use Web-standard APIs (`fetch`, `crypto.subtle`, `TextEncoder`, etc.).
- **Preserve API and export contracts.** Do not change request/response shapes, query parameters, or export field names without explicit requirement.
- **Preserve Unix millisecond integer timestamps.** All timestamps are stored as raw integer values in milliseconds. Do not switch to ISO strings or `Date` objects in the database or API layer.
- **Use `apiOk` and `apiError`** from `app/lib/api-response.ts` for all new API endpoints.
- **Use documented `ErrorCode` values** from `docs/API.md`. To add a new error code, update both the `ErrorCode` type and `docs/API.md` in the same patch.
- **Do not make schema changes** unless explicitly required. Schema changes require migration generation, local testing, and production deployment coordination.
- **Add or update tests** for any behavior changes. Pure documentation changes do not require tests.

## UI Review Checklist

Before completing UI work, verify the following:

```text
- [ ] `bun run check` passes
- [ ] `bun run build` succeeds
- [ ] Relevant unit tests pass (`bun run test`)
- [ ] Relevant Playwright/e2e tests pass when behavior or navigation changed (`bun run test:e2e`)
- [ ] `git diff --check` reports no whitespace errors
- [ ] Mobile layout does not overflow or break
- [ ] Page has a useful route head title
- [ ] Forms have labels and visible error states
- [ ] Buttons and links are semantically correct (`<button>` vs `<a>`)
- [ ] Icon-only controls have accessible names
- [ ] The dark-only runtime theme is consistent in SSR, hydration, and reloads
- [ ] No avoidable hardcoded colors were introduced
- [ ] No unnecessary client-side data waterfalls were introduced
```

## References

- [TanStack Start documentation](https://tanstack.com/start/latest)
- [TanStack Router documentation](https://tanstack.com/router/latest)
- [WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/)
- [Tailwind CSS 4 Documentation](https://tailwindcss.com/docs)

---
<!-- Last Updated: 2026-06-14 -->
