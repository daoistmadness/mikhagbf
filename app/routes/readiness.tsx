import React from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowRight, CheckCircle2, Grid2X2, ShieldCheck, Swords } from 'lucide-react';
import { apiFetch, type ServerLoaderContext } from '../lib/api-fetch';
import { PageHeader } from '../lib/components/page-header';

type Check = { key: string; label: string; ready: boolean; fixHref: string };
type Element = {
  element: string;
  state: string;
  gridCount: number;
  teamCount: number;
  weaponCopyQuantity: number;
  summonCopyQuantity: number;
  grids: Array<{ id: number; name: string; category: string; weaponCount: number; summonCount: number; teamCount: number; highlanderRelevant: boolean; highlanderValid: boolean; warnings: string[]; editHref: string }>;
  teams: Array<{ id: number; name: string; type: string; linkedGridName: string | null; gridLinked: boolean; gridElementMatches: boolean; mcClassFilled: boolean; mcSkillsFilled: boolean; characterCount: number; warnings: string[]; editHref: string }>;
  warnings: string[];
  setupWarnings: string[];
};
type Report = { data: { aiExportReady: boolean; aiExportChecks: Check[]; elements: Element[]; nextFixes: Array<{ element: string; severity: string; message: string; fixHref: string }>; routineSummary: unknown } };

export const Route = createFileRoute('/readiness')({
  loader: async ({ serverContext }: { serverContext?: ServerLoaderContext }): Promise<Report> => {
    const response = await apiFetch('/api/readiness', undefined, serverContext);
    if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to view readiness.' : 'Failed to load readiness.');
    return response.json() as Promise<Report>;
  },
  head: () => ({ meta: [{ title: 'Readiness | Mikhagbf' }, { name: 'description', content: 'Assess account, grid, team, and export readiness before planning.' }] }),
  component: ReadinessPage
});

const stateBadge = (state: string) => state === 'Ready' ? 'badge-success' : state === 'Warning' ? 'badge-warning' : state === 'Incomplete' ? 'badge-error' : 'badge-info';

function ReadinessPage() {
  const report = Route.useLoaderData().data;
  const readyChecks = report.aiExportChecks.filter((check) => check.ready).length;
  const readyElements = report.elements.filter((element) => element.state === 'Ready').length;
  const totalBuilds = report.elements.reduce((total, element) => total + element.gridCount + element.teamCount, 0);
  const checkPercent = report.aiExportChecks.length ? Math.round((readyChecks / report.aiExportChecks.length) * 100) : 0;

  return <div className="max-w-7xl space-y-6">
    <PageHeader eyebrow="Build / Account health" title="Readiness Dashboard" description="Scan account coverage, build quality, and export prerequisites by element." actions={<span className={`badge badge-lg ${report.aiExportReady ? 'badge-success' : 'badge-warning'}`}><ShieldCheck aria-hidden="true" className="size-4" /> AI export {report.aiExportReady ? 'ready' : 'needs setup'}</span>} />

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Readiness summary">
      {[
        { label: 'Export checks', value: `${readyChecks}/${report.aiExportChecks.length}`, detail: `${checkPercent}% complete`, icon: CheckCircle2 },
        { label: 'Ready elements', value: `${readyElements}/${report.elements.length}`, detail: 'Element build coverage', icon: ShieldCheck },
        { label: 'Configured builds', value: totalBuilds, detail: 'Grids and teams', icon: Grid2X2 },
        { label: 'Open fixes', value: report.nextFixes.length, detail: report.nextFixes.length ? 'Review in priority order' : 'No blockers found', icon: AlertTriangle }
      ].map(({ label, value, detail, icon: Icon }) => <article key={label} className="app-surface p-4"><div className="flex items-start justify-between gap-3"><div><p className="app-eyebrow">{label}</p><p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p><p className="mt-1 text-sm text-base-content/75">{detail}</p></div><Icon aria-hidden="true" className="size-5 text-primary" /></div></article>)}
    </section>

    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
      <section className="app-surface p-5"><div className="flex items-start justify-between gap-4"><div><p className="app-eyebrow">Priority queue</p><h2 className="mt-2 text-xl font-semibold">Fix next</h2><p className="mt-1 text-sm text-base-content/75">Highest-impact setup gaps first.</p></div><span className="badge badge-outline">{report.nextFixes.length} open</span></div><div className="mt-4 divide-y divide-border">{report.nextFixes.map((fix, index) => <div key={`${fix.element}-${fix.message}`} className="grid gap-3 py-4 sm:grid-cols-[2rem_auto_1fr_auto] sm:items-center"><span className="text-sm tabular-nums text-base-content/70">{String(index + 1).padStart(2, '0')}</span><span className={`badge badge-sm ${fix.severity === 'Warning' ? 'badge-warning' : fix.severity === 'Incomplete' ? 'badge-error' : 'badge-info'}`}>{fix.severity}</span><div><p className="text-sm font-medium">{fix.element}</p><p className="readiness-copy">{fix.message}</p></div>{fix.fixHref && <Link className="btn btn-outline btn-sm readiness-action justify-self-start sm:justify-self-end" to={fix.fixHref as never}>Fix <ArrowRight aria-hidden="true" className="size-4" /></Link>}</div>)}{!report.nextFixes.length && <div className="py-8 text-center"><CheckCircle2 aria-hidden="true" className="mx-auto size-7 text-success" /><p className="mt-2 font-medium">No blocking setup gaps found.</p><p className="mt-1 text-sm text-base-content/75">Your current readiness checks are clear.</p></div>}</div></section>

      <section className="app-surface p-5"><p className="app-eyebrow">Export gate</p><div className="mt-2 flex items-end justify-between gap-3"><h2 className="text-xl font-semibold">AI export checks</h2><strong className="text-2xl tabular-nums text-primary">{checkPercent}%</strong></div><progress className="progress progress-primary mt-4 w-full" value={readyChecks} max={Math.max(report.aiExportChecks.length, 1)} aria-label={`${readyChecks} of ${report.aiExportChecks.length} export checks ready`} /><div className="mt-4 divide-y divide-border">{report.aiExportChecks.map((check) => <Link key={check.key} to={check.fixHref as never} className="flex min-h-11 items-center justify-between gap-3 py-3 text-sm hover:text-primary"><span>{check.label}</span><span className={`badge badge-sm ${check.ready ? 'badge-success' : 'badge-error'}`}>{check.ready ? 'Ready' : 'Missing'}</span></Link>)}</div></section>
    </div>

    <div className="grid gap-4 xl:grid-cols-2">{report.elements.map((element) => <section key={element.element} className="app-surface overflow-hidden"><header className="border-b border-border p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2"><h2 className="text-xl font-semibold">{element.element}</h2><span className={`badge badge-sm ${stateBadge(element.state)}`}>{element.state}</span></div><p className="mt-1 text-sm text-base-content/75">{element.weaponCopyQuantity} weapon copies · {element.summonCopyQuantity} summon copies</p></div><div className="flex gap-2"><Link className="btn btn-outline btn-sm" to="/grids"><Grid2X2 aria-hidden="true" className="size-4" /> Grids</Link><Link className="btn btn-outline btn-sm" to="/teams"><Swords aria-hidden="true" className="size-4" /> Teams</Link></div></div></header><div className="grid divide-y divide-border lg:grid-cols-2 lg:divide-x lg:divide-y-0"><ElementRows title="Grids" count={element.gridCount}>{element.grids.map((grid) => <div key={grid.id} className="py-3"><div className="flex justify-between gap-2"><Link className="font-medium text-primary" to={grid.editHref as never}>{grid.name}</Link>{grid.highlanderRelevant && <span className={`badge badge-sm ${grid.highlanderValid ? 'badge-success' : 'badge-error'}`}>Highlander</span>}</div><p className="mt-1 text-sm text-base-content/75">{grid.weaponCount} weapons · {grid.summonCount} summons · {grid.teamCount} teams</p>{grid.warnings.map((warning) => <p key={warning} className="mt-1 text-sm text-warning">{warning}</p>)}</div>)}{!element.grids.length && <EmptyRow label="No grids yet" />}</ElementRows><ElementRows title="Teams" count={element.teamCount}>{element.teams.map((team) => <div key={team.id} className="py-3"><div className="flex justify-between gap-2"><Link className="font-medium text-primary" to="/teams">{team.name}</Link><span className={`badge badge-sm ${team.gridLinked && team.gridElementMatches ? 'badge-success' : 'badge-error'}`}>{team.gridLinked && team.gridElementMatches ? 'Grid linked' : 'Grid issue'}</span></div><p className="mt-1 text-sm text-base-content/75">{team.type} · {team.linkedGridName || 'No grid'} · {team.characterCount} characters</p>{team.warnings.map((warning) => <p key={warning} className="mt-1 text-sm text-warning">{warning}</p>)}</div>)}{!element.teams.length && <EmptyRow label="No teams yet" />}</ElementRows></div></section>)}</div>
  </div>;
}

function ElementRows({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return <div className="p-5"><div className="flex items-center justify-between"><h3 className="font-semibold">{title}</h3><span className="text-xs tabular-nums text-base-content/50">{count}</span></div><div className="mt-2 divide-y divide-border">{children}</div></div>;
}

function EmptyRow({ label }: { label: string }) {
  return <p className="py-5 text-sm text-base-content/55">{label}. Add one to make this element actionable.</p>;
}
