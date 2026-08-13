# UI/UX Standard

Mikhagbf is a dense but readable Granblue Fantasy tactical planning workspace. It
should feel modern, focused, game-aware, premium, calm, data-dense, clear,
responsive, and accessible — not like a generic DaisyUI demo or an admin/debug
panel.

## Design foundation

The product uses `dark` as its sole active runtime theme. The retained `skyfall`
CSS/source is inactive and preserved for a future redesign; no runtime theme
toggle is exposed while only one theme is active. Components consume semantic
application tokens (`base-*`, `*-content`, `primary`,
`secondary`, `accent`, `neutral`, `info`, `success`, `warning`, `error`) rather
than hard-coded surface colors.

The palette has layered midnight surfaces, cool sky-blue action/focus color, and a
restrained warm gold for milestones and GBF flavor. Gold is not the default active
state for every navigation item. Fire, Water, Earth, Wind, Light, and Dark colors
are reserved for actual game-element meaning.

## Typography

- Body text: 15–16px with approximately 1.45–1.65 line height.
- Dense metadata: 12–13px; never use 10–11px for meaningful content.
- Section headings: 18–22px.
- Page headings: 28–36px on desktop.
- Hero headings: 42–56px where the landing hierarchy needs it.

Use one primary UI sans-serif family. A restrained display face may appear on
marketing headings, but the landing page and application shell must still feel like
the same product.

## Layout and spacing

Use a 4px spacing rhythm: 4, 8, 12, 16, 20, 24, 32, 40, 48, and 64px. The
authenticated shell uses a legible 230–270px navigation rail and a fluid main area
up to roughly 1280–1440px. Marketing content uses a centered 1120–1280px container.

Cards are reserved for distinct data groups or actionable modules. They use a
subtle border, visible surface contrast, 12–16px radius, and 16–24px padding; no
heavy shadow or wall of equal-weight boxes. Use sections and rows for repeated
content.

## Interaction states

Every interactive control has intentional default, hover, `:focus-visible`, active,
selected, disabled, loading, and relevant error states. Primary buttons are for the
single dominant local action; secondary and ghost controls carry lower emphasis;
destructive styling is reserved for data-loss actions. Important controls target
approximately 40–44px touch size, especially below 768px.

## Responsive behavior

Validate 390×844, 768×1024, 1024×768, 1440×900, and 1920×1080. At mobile widths:

- the navigation becomes a drawer/sheet;
- actions remain reachable and touch-friendly;
- grids become one column where comparison is not essential;
- tables use a safe overflow wrapper or a readable row/card alternative;
- dialogs fit the viewport;
- page-level horizontal overflow is zero.

## Accessibility

Target WCAG 2.2 AA. Maintain 4.5:1 contrast for normal text and 3:1 for large
text, visible keyboard focus, meaningful heading order, landmarks, explicit labels,
accessible error summaries, accessible dialog focus, reduced-motion support, and
accessible names for icon-only buttons. Never use color alone to communicate state.

## Product surfaces

The landing page should explain what the product is, who it serves, why the private
workspace matters, and how to start. It should show product proof rather than a
uniform wall of feature cards.

The application shell should provide product identity, contextual tools, account
controls, grouped navigation, a single clear active state, and a mobile
drawer. The dashboard should lead with account state, a primary next action, readable
KPIs, a compact progress checklist, readiness, and a small set of quick actions.

Data-heavy pages require clear search/filter controls, counts, loading/error/empty
states, readable tables or cards, and no raw server exceptions. Forms need visible
labels, helper text where useful, nearby validation, disabled/loading submission
states, and confirmation before destructive operations. Token + PIN authentication
must explain the recovery token and PIN as separate concepts without implying the
token can be recovered.

## Public authentication family

`/landing`, `/login`, and `/welcome` use the same public visual language and do
not render the authenticated sidebar. Anonymous `/` and private deep links enter
this public flow before private data is loaded. `/landing?next=...` and
`/login?next=...` preserve only validated same-origin application paths.

The login form uses generic credential errors and retains the D1-backed failed
attempt limit. Account creation shows the Recovery Token once, offers a copy
control, requires an explicit saved-token acknowledgement, never places the token
in a URL or local storage, and does not depend on the admin configuration. Logout
returns to `/landing`; browser Back may show historical pixels, but subsequent
private requests must remain unauthorized.

## Imagery and motion

Character, weapon, and summon imagery comes from validated `image_url`/`image_file`
registry data populated by the Wiki sync pipeline, with an initials fallback. Do not
invent static asset paths. Non-critical images are lazy-loaded; SSR and the current
data-fetching boundaries remain intact.

Motion is restrained: use short transitions for drawer, focus, accordion, progress,
and toast changes. Respect `prefers-reduced-motion` and avoid continuous decorative
animation.

## Review checklist

Before accepting a UI phase, inspect representative landing, login, dashboard,
characters, grids, and teams views at mobile, compact, normal, and wide desktop
sizes. Verify keyboard reachability, focus visibility, readable hierarchy, no
horizontal overflow, dark-only theme consistency, and intentional empty/loading/error
states. Add a small number of durable Playwright assertions rather than hundreds of
brittle screenshots.
