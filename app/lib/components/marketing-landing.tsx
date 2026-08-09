import React from 'react';
import { Link } from '@tanstack/react-router';

const features = [
  {
    code: 'CHR',
    title: 'Roster & Progression Tracking',
    description:
      'Track characters, weapons, summons, and progression (Eternals, Evokers, Sandbox zones, and Proud clears) in one unified dashboard.'
  },
  {
    code: 'GRD',
    title: 'Grid & Team Planning',
    description:
      'Build precise layouts for all elements. Optimize weapon keys, mainhands, summons, frontline/backline characters, and plan GW/Unite and Fight readiness.'
  },
  {
    code: 'RPT',
    title: 'Tasks & Sandbox Checks',
    description:
      'Never miss daily host checks, weekly skips, or monthly chores. Setup custom tasks to track Sandbox farming or proud quest clears.'
  },
  {
    code: 'API',
    title: 'Export for AI Analysis',
    description:
      'Export structured roster JSON safely for external AI analysis, planning workflows, and long-term account review.'
  },
  {
    code: 'PUB',
    title: 'Optional Public Share',
    description:
      'Publish securely randomized share URLs of your GBF roster snapshot without exposing usernames, emails, or personal details.'
  }
] as const;

const safetyItems = [
  ['No Email Required', 'Your registration stores zero personal identifiers.'],
  ['Token + PIN Login', 'Use a private 20-digit token and PIN without email or shared account state.'],
  ['Optional Sharing', 'Roster exports are disabled by default and remain under your control.'],
  ['Account-Scoped Isolation', 'Roster, grid, team, and task states are partitioned per user.']
] as const;

const steps = [
  ['1', 'Create Account', 'Instantly spin up a private partition in seconds.'],
  ['2', 'Save Token', 'Securely save your generated 20-digit numeric recovery key.'],
  ['3', 'Sync Registry', 'Import weapons, characters, and summons via browser wiki sync.'],
  ['4', 'Track Roster', 'Record stars, transcendence depths, keys, and teams.'],
  ['5', 'Export or Share', 'Export structured roster JSON or distribute read-only links.']
] as const;

export function MarketingLanding() {
  return (
    <main className="min-h-screen overflow-x-clip bg-neutral text-neutral-content selection:bg-primary selection:text-primary-content">
      <header className="border-b border-neutral-content/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="py-3 text-[0.65rem] uppercase tracking-[0.32em] text-neutral-content/65 sm:flex sm:items-center sm:justify-between">
            <p>Privacy-First GBF Tracking</p>
            <p>Private workspace • Token + PIN login • Structured exports</p>
          </div>
          <div className="flex items-center justify-between gap-4 border-t border-neutral-content/10 py-5">
            <div className="min-w-0">
              <p className="font-mono text-xs uppercase tracking-[0.28em] text-warning">🌌 GBF Roster Manager</p>
              <p className="mt-1 text-sm text-neutral-content/65">Private roster planning for Granblue Fantasy tacticians</p>
            </div>
            <Link to="/login" className="btn btn-ghost btn-sm">Log in</Link>
          </div>
        </div>
      </header>

      <section className="border-b border-neutral-content/10">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(20rem,0.9fr)] lg:px-8 lg:py-20">
          <div className="space-y-7">
            <div className="flex flex-wrap items-center gap-3">
              <span className="badge badge-outline border-warning/40 px-3 py-3 font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Now Live</span>
              <span className="text-xs uppercase tracking-[0.32em] text-neutral-content/65">Field Manual / Account Archive / Tactical Export</span>
            </div>
            <div className="space-y-5">
              <h1 className="max-w-4xl font-serif text-5xl leading-none tracking-tight text-neutral-content sm:text-6xl lg:text-7xl">
                The private roster planner for <span className="text-warning">Granblue Fantasy</span> tacticians
              </h1>
              <p className="max-w-3xl text-lg leading-8 text-neutral-content/72">
                Track characters, weapons, summons, grids, teams, and progression (Sandbox, Evokers, Eternals, Proud clears, and tasks) in a private, secure workspace.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/welcome" className="btn btn-warning min-h-12 px-7 text-sm font-bold uppercase tracking-[0.18em] text-warning-content">Create Free Account</Link>
              <p className="text-sm text-neutral-content/70">Register, sync your roster, and start planning in a private account workspace.</p>
            </div>
          </div>

          <div className="relative min-w-0 overflow-hidden rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
            <div className="pointer-events-none absolute inset-0">
              <div className="absolute left-[18%] top-[18%] h-px w-[64%] bg-neutral-content/12" />
              <div className="absolute left-[18%] top-[18%] h-[56%] w-px bg-neutral-content/12" />
              <div className="absolute right-[18%] top-[18%] h-[56%] w-px bg-neutral-content/12" />
              <div className="absolute left-[18%] bottom-[24%] h-px w-[64%] bg-neutral-content/12" />
              <div className="absolute left-1/2 top-[18%] h-[56%] w-px -translate-x-1/2 bg-warning/30" />
              <div className="absolute left-[18%] top-[46%] h-px w-[64%] bg-warning/20" />
            </div>
            <div className="relative grid gap-4 sm:grid-cols-2">
              <div className="rounded-box border border-neutral-content/10 bg-neutral/70 p-4">
                <p className="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Registry</p>
                <p className="mt-2 font-serif text-2xl text-neutral-content">Weapons / Summons / Characters</p>
                <p className="mt-2 text-sm leading-6 text-neutral-content/65">Track the state of the roster with structured records for each grid.</p>
              </div>
              <div className="rounded-box border border-neutral-content/10 bg-neutral/70 p-4">
                <p className="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Account</p>
                <p className="mt-2 font-serif text-2xl text-neutral-content">Token + PIN Login</p>
                <p className="mt-2 text-sm leading-6 text-neutral-content/65">Keep the workspace private with Token + PIN access.</p>
              </div>
              <div className="rounded-box border border-neutral-content/10 bg-neutral/70 p-4 sm:col-span-2">
                <p className="font-mono text-[0.65rem] uppercase tracking-[0.28em] text-warning">Operational Promise</p>
                <p className="mt-2 font-serif text-2xl text-neutral-content">The workspace stays focused on the current state of your account, ready for planning and export.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-neutral-content/10">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
          <div className="grid gap-10 lg:grid-cols-[minmax(16rem,0.32fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <p className="font-mono text-xs uppercase tracking-[0.32em] text-warning">Features</p>
              <h2 className="font-serif text-4xl leading-tight text-neutral-content sm:text-5xl">Everything needed to track and plan your account</h2>
              <p className="max-w-sm text-sm leading-7 text-neutral-content/65">Track the record, map the equipment, and keep each export aligned to the exact state of the account.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {features.map((feature, index) => (
                <article key={feature.code} className={`rounded-box border border-neutral-content/10 bg-base-100/5 p-5 ${index === 1 || index > 2 ? 'md:col-span-2' : ''}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">{feature.code}</p>
                      <h3 className="mt-3 font-serif text-2xl text-neutral-content">{feature.title}</h3>
                    </div>
                    <span className="text-xs uppercase tracking-[0.28em] text-neutral-content/70">Node {index + 1}</span>
                  </div>
                  <p className="mt-4 max-w-2xl text-sm leading-7 text-neutral-content/68">{feature.description}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-neutral-content/10 bg-base-100/5">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,0.95fr)_minmax(18rem,0.75fr)] lg:px-8 lg:py-18">
          <div className="rounded-box border border-neutral-content/10 bg-neutral p-5 sm:p-6">
            <p className="font-mono text-xs uppercase tracking-[0.32em] text-warning">Structured Roster Export</p>
            <h2 className="mt-2 font-serif text-3xl text-neutral-content sm:text-4xl">Export portable JSON for external AI analysis</h2>
            <p className="mt-5 text-sm leading-7 text-neutral-content/72">Export structured roster and account data as portable JSON for external AI analysis, planning workflows, and long-term optimization.</p>
            <div className="mt-5 rounded-box border border-neutral-content/10 bg-base-100/5 p-4">
              <p className="font-mono text-xs text-warning">GET /api/export/roster</p>
              <div className="mt-3 flex flex-wrap gap-2 text-sm text-neutral-content/70">
                {['scope=full', 'scope=owned-characters', 'scope=characters&element=Fire', 'scope=team&element=Fire', 'include_unowned=true'].map((label) => <span key={label} className="badge badge-outline border-neutral-content/15 px-3 py-3 text-neutral-content">{label}</span>)}
              </div>
            </div>
          </div>
          <div className="rounded-box border border-neutral-content/10 bg-base-100/5 p-5 sm:p-6">
            <p className="font-mono text-xs uppercase tracking-[0.32em] text-warning">Zero-PII Trust</p>
            <h3 className="mt-2 font-serif text-3xl text-neutral-content">Private by design</h3>
            <p className="mt-3 text-sm leading-7 text-neutral-content/80">Your account data stays in a private workspace with no personal identifiers, isolated login state, and user-controlled exports.</p>
            <div className="mt-6 space-y-4">
              {safetyItems.map(([title, text]) => <div key={title} className="border-l border-warning/40 pl-4"><p className="font-semibold text-neutral-content">{title}</p><p className="mt-1 text-sm leading-6 text-neutral-content/80">{text}</p></div>)}
            </div>
          </div>
        </div>
      </section>

      <section className="border-b border-neutral-content/10">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-18">
          <div className="grid gap-10 lg:grid-cols-[minmax(16rem,0.32fr)_minmax(0,1fr)]">
            <div className="space-y-4"><p className="font-mono text-xs uppercase tracking-[0.32em] text-warning">Onboarding</p><h2 className="font-serif text-4xl leading-tight text-neutral-content sm:text-5xl">Start planning in five simple steps</h2><p className="max-w-sm text-sm leading-7 text-neutral-content/65">From registration to roster sync, the setup flow gets the workspace ready for planning quickly.</p></div>
            <ol className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              {steps.map(([num, title, text]) => <li key={num} className="rounded-box border border-neutral-content/10 bg-base-100/5 p-5"><p className="font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Step {num}</p><h3 className="mt-3 font-serif text-2xl text-neutral-content">{title}</h3><p className="mt-3 text-sm leading-7 text-neutral-content/68">{text}</p></li>)}
            </ol>
          </div>
        </div>
      </section>

      <footer className="bg-neutral py-8"><div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8"><div className="border border-neutral-content/10 bg-base-100/5 p-5 text-sm leading-7 text-neutral-content/70 sm:p-6"><div className="flex flex-wrap gap-x-6 gap-y-2 border-b border-neutral-content/10 pb-4 text-xs font-mono uppercase tracking-[0.15em]"><Link to="/gbf" className="text-warning hover:underline">Planning Library</Link><a href="/gbf/roster-planner" className="text-neutral-content/78 hover:underline">Roster Planner</a><a href="/gbf/weapon-grid-planner" className="text-neutral-content/78 hover:underline">Grid Planner</a><a href="/gbf/team-planner" className="text-neutral-content/78 hover:underline">Team Planner</a><a href="/gbf/ai-roster-analysis-export" className="text-neutral-content/78 hover:underline">AI Export</a></div><p className="mt-4 font-mono text-[0.68rem] uppercase tracking-[0.28em] text-warning">Colophon</p><p>© 2026 GBF Roster Manager. Built with privacy and high performance in mind.</p><p className="font-mono text-[0.68rem] uppercase tracking-[0.24em] text-neutral-content/70">Private roster planning. Structured exports. Built for long-term GBF optimization.</p></div></div></footer>
    </main>
  );
}
