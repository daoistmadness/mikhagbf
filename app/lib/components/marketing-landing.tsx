import React from 'react';
import { Link, useLocation } from '@tanstack/react-router';
import { ArrowRight, Download, Grid2X2, LockKeyhole, ShieldCheck, Sparkles, Swords, Users } from 'lucide-react';
import { loginHref, welcomeHref } from '../route-security';

const capabilities = [
  ['01', 'Roster memory', 'Keep characters, weapons, summons, progression, and notes together instead of rebuilding your account context every time you plan.'],
  ['02', 'Build decisions', 'Connect real copy state to element grids, teams, readiness checks, and the next decision worth making.'],
  ['03', 'Portable output', 'Export structured roster data for external AI analysis or share a read-only snapshot when you choose.']
] as const;

const workflow = [
  ['Create', 'Open a private Token + PIN workspace.'],
  ['Sync', 'Bring the GBF Wiki registry into your account.'],
  ['Plan', 'Mark ownership, build grids, and shape teams.'],
  ['Review', 'Export or share only when the account is ready.']
] as const;

function ProductPreview() {
  return (
    <div className="landing-preview overflow-hidden rounded-2xl border border-border bg-card shadow-xl shadow-primary/5">
      <div className="flex items-center justify-between border-b border-border px-4 py-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2 font-medium text-foreground"><Grid2X2 aria-hidden="true" className="size-4 text-primary" />Account overview</span>
        <span>Live workspace</span>
      </div>
      <div className="grid gap-3 p-4 sm:p-5">
        <div className="flex items-end justify-between gap-3"><div><p className="app-eyebrow">Account readiness</p><p className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Build from what you own.</p></div><span className="badge badge-success badge-outline">5 / 8 ready</span></div>
        <div className="h-2 overflow-hidden rounded-full bg-base-300"><div className="h-full w-[62%] rounded-full bg-primary" /></div>
        <div className="grid grid-cols-3 gap-2">
          {[[Users, 'Characters', '42'], [Grid2X2, 'Grids', '6'], [Swords, 'Teams', '4']].map(([Icon, label, value]) => <div key={label as string} className="rounded-xl border border-border bg-background p-3"><Icon aria-hidden="true" className="size-4 text-muted-foreground" /><p className="mt-3 text-[0.65rem] text-muted-foreground">{label as string}</p><p className="mt-0.5 text-xl font-semibold">{value as string}</p></div>)}
        </div>
        <div className="rounded-xl border border-primary/25 bg-primary/8 p-3"><div className="flex items-center justify-between gap-3"><p className="text-xs font-semibold text-primary">NEXT DECISION</p><ArrowRight aria-hidden="true" className="size-4 text-primary" /></div><p className="mt-1 text-sm font-medium">Add weapon copies before grid review.</p></div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-border px-3 py-2.5"><p className="text-[0.65rem] text-muted-foreground">TASKS TODAY</p><p className="mt-1 text-sm font-semibold">4 of 6 complete</p></div>
          <div className="rounded-lg border border-border px-3 py-2.5"><p className="text-[0.65rem] text-muted-foreground">GRID HEALTH</p><p className="mt-1 text-sm font-semibold">5 ready · 1 review</p></div>
        </div>
      </div>
    </div>
  );
}

export function MarketingLanding({ authenticated = false }: { authenticated?: boolean }) {
  const location = useLocation();
  const next = new URLSearchParams(location.searchStr).get('next');
  const login = loginHref(next);
  const welcome = welcomeHref(next);

  return (
    <main className="landing-shell min-h-screen overflow-x-clip bg-base-100 text-base-content">
      <header className="border-b border-base-content/10">
        <div className="mx-auto flex max-w-[80rem] items-center justify-between gap-5 px-4 py-5 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3 rounded-xl" aria-label="Mikhagbf home">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary"><Grid2X2 aria-hidden="true" className="size-5" /></span>
            <span><span className="block text-base font-semibold tracking-tight sm:text-lg">Mikhagbf</span><span className="block text-xs text-base-content/55">GBF roster workspace</span></span>
          </Link>
          <nav aria-label="Public navigation" className="flex items-center gap-2 sm:gap-3">
            <Link to="/gbf" className="hidden rounded-lg px-3 py-2 text-sm text-base-content/65 hover:bg-base-200 hover:text-base-content sm:inline-flex">Planning library</Link>
            {authenticated ? <Link to="/dashboard" className="btn btn-primary btn-sm">Open workspace</Link> : <>
              <a href={login} className="btn btn-ghost btn-sm">Log in</a>
              <a href={welcome} className="btn btn-primary btn-sm"><span className="sm:hidden">Join</span><span className="hidden sm:inline">Create account</span></a>
            </>}
          </nav>
        </div>
      </header>

      <section className="mx-auto grid max-w-[80rem] gap-12 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[minmax(0,0.9fr)_minmax(28rem,1.1fr)] lg:items-center lg:px-8 lg:py-28">
        <div className="space-y-8">
          <div className="space-y-3"><p className="app-eyebrow">Private tactical planning</p><p className="text-sm text-base-content/55">For Granblue Fantasy players who are tired of losing the thread.</p></div>
          <div className="space-y-6"><h1 className="max-w-3xl text-5xl font-semibold leading-[1.02] tracking-[-0.045em] sm:text-6xl lg:text-7xl">The private roster planner for <span className="text-primary">Granblue Fantasy tacticians</span></h1><p className="max-w-xl text-lg leading-8 text-base-content/70">Keep your roster, copy state, grids, teams, and progression in one calm workspace — then turn that record into the next decision.</p></div>
          <div className="flex flex-wrap items-center gap-3">{authenticated ? <a href="/dashboard" className="btn btn-primary min-h-12 px-6">Continue planning</a> : <><a href={welcome} className="btn btn-primary min-h-12 px-6">Create Free Account</a><a href={login} className="btn btn-outline min-h-12 px-6">Sign in with Token + PIN</a></>}</div>
          <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2"><span className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2"><LockKeyhole aria-hidden="true" className="size-4 text-primary" /> No email required</span><span className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2"><Download aria-hidden="true" className="size-4 text-primary" /> Your exports stay yours</span></div>
        </div>
        <ProductPreview />
      </section>

      <section className="border-y border-border bg-muted/45"><div className="mx-auto grid max-w-[80rem] gap-8 px-4 py-12 sm:px-6 lg:grid-cols-[0.7fr_1.3fr] lg:px-8"><div><p className="app-eyebrow">A record you can use</p><h2 className="mt-3 max-w-md text-3xl font-semibold tracking-tight sm:text-4xl">Less account archaeology. More actual planning.</h2></div><div><p className="max-w-2xl text-lg leading-8 text-muted-foreground">Mikhagbf keeps canonical registry data separate from your owned state, so a Wiki sync can refresh the catalog without erasing the decisions you made about your account.</p><div className="mt-5 grid gap-2 sm:grid-cols-3">{[[ShieldCheck, 'Private state'], [Sparkles, 'Fresh registry'], [Grid2X2, 'Reusable builds']].map(([Icon, label]) => <div key={label as string} className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2.5 text-sm font-medium"><Icon aria-hidden="true" className="size-4 text-primary" />{label as string}</div>)}</div></div></div></section>

      <section className="mx-auto max-w-[80rem] px-4 py-16 sm:px-6 lg:px-8 lg:py-24"><div className="grid gap-10 lg:grid-cols-[0.65fr_1.35fr]"><div><p className="app-eyebrow">What stays together</p><h2 className="mt-3 max-w-sm text-3xl font-semibold tracking-tight sm:text-4xl">One workspace for the decisions around a build.</h2></div><div className="divide-y divide-base-content/10 border-y border-base-content/10">{capabilities.map(([number, title, description]) => <article key={number} className="grid gap-4 py-7 sm:grid-cols-[3rem_12rem_1fr] sm:items-start"><span className="font-mono text-sm text-accent">{number}</span><h3 className="text-xl font-semibold">{title}</h3><p className="max-w-xl leading-7 text-base-content/65">{description}</p></article>)}</div></div></section>

      <section className="border-y border-base-content/10 bg-base-200/35"><div className="mx-auto grid max-w-[80rem] gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[0.7fr_1.3fr] lg:px-8 lg:py-24"><div><p className="app-eyebrow">The workflow</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Start with the record. End with a plan.</h2></div><ol className="grid gap-3 sm:grid-cols-2">{workflow.map(([title, text], index) => <li key={title} className="app-surface flex gap-4 p-5"><span className="font-mono text-sm text-primary">0{index + 1}</span><div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-6 text-base-content/65">{text}</p></div></li>)}</ol></div></section>

      <section className="mx-auto max-w-[80rem] px-4 py-16 sm:px-6 lg:px-8 lg:py-24"><div className="app-surface-elevated grid gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_auto] lg:items-center"><div><p className="app-eyebrow">Private by design</p><h2 className="mt-3 max-w-2xl text-3xl font-semibold tracking-tight sm:text-4xl">Your account state is not a marketing asset.</h2><p className="mt-4 max-w-2xl leading-7 text-base-content/65">Token + PIN access, account-scoped data, optional public sharing, and structured exports you initiate yourself. The workspace is built around ownership and recovery safety.</p></div>{authenticated ? <a href="/dashboard" className="btn btn-primary min-h-12 px-6">Open workspace</a> : <a href={welcome} className="btn btn-primary min-h-12 px-6">Open a private workspace</a>}</div></section>

      <footer className="border-t border-base-content/10"><div className="mx-auto max-w-[80rem] px-4 py-12 sm:px-6 lg:px-8"><p className="max-w-3xl text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Keep the account context. Make the next build easier.</p><div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-base-content/10 pt-5 text-sm text-base-content/55"><div className="flex flex-wrap gap-x-5 gap-y-2"><Link to="/gbf" className="hover:text-base-content">Planning library</Link><a href={login} className="hover:text-base-content">Log in</a><a href={welcome} className="hover:text-base-content">Create account</a></div><p>© 2026 Mikhagbf Roster Manager</p></div></div></footer>
    </main>
  );
}
