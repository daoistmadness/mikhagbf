import React, { useEffect, useState } from 'react';
import { createRootRoute, HeadContent, Link, Outlet, Scripts, redirect, useLocation, useMatches } from '@tanstack/react-router';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { BookOpen, Boxes, CheckCircle2, ChevronRight, CircleGauge, ClipboardCheck, Download, Grid2X2, Library, LogOut, Menu, Moon, RefreshCw, Shield, ShieldCheck, Sparkles, Sun, Swords, UserCircle2, Users, Zap } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { authEntryHref, currentPath, isAuthenticationEntryPath, isPublicPagePath, postAuthPath } from '../lib/route-security';
import { resolveRouteSession } from '../lib/route-session';
import '../styles/app.css';

export const Route = createRootRoute({
  beforeLoad: async ({ location }) => {
    const needsSession = isAuthenticationEntryPath(location.pathname) || !isPublicPagePath(location.pathname);
    if (!needsSession) return;

    const session = await resolveRouteSession();
    const authenticated = session.status === 'authenticated';

    if (isAuthenticationEntryPath(location.pathname)) {
      if (authenticated) {
        const next = new URLSearchParams(location.searchStr).get('next');
        throw redirect({ href: postAuthPath(next) });
      }
      return;
    }

    if (isPublicPagePath(location.pathname)) return;
    if (session.status === 'error') throw new Error('Authentication service unavailable.');
    if (!authenticated) throw redirect({ href: authEntryHref(currentPath(location.pathname, location.searchStr)) });
  },
  head: () => ({ meta: [{ title: 'Mikhagbf — GBF Roster Manager' }] }),
  component: RootLayout,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound
});

function RouteError({ error, reset }: ErrorComponentProps) {
  const message = error instanceof Error ? error.message : 'The page could not be loaded.';
  const authRequired = /sign in|authentication required/i.test(message);

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center gap-5 px-4 py-16">
      <Alert variant={authRequired ? 'default' : 'destructive'}>
        <ShieldCheck className="size-4" />
        <div>
          <AlertTitle>{authRequired ? 'Sign in required' : 'Page unavailable'}</AlertTitle>
          <AlertDescription>{message}</AlertDescription>
        </div>
      </Alert>
      <div className="flex flex-wrap gap-3">
        <Link to={authRequired ? '/login' : '/'} className={buttonVariants({ variant: 'default' })}>
          {authRequired ? 'Sign in' : 'Back to dashboard'}
        </Link>
        <Button variant="outline" onClick={() => reset()}>Try again</Button>
      </div>
    </div>
  );
}

function RouteNotFound() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col justify-center gap-5 px-4 py-16">
      <Alert>
        <Library className="size-4" />
        <div>
          <AlertTitle>Page not found</AlertTitle>
          <AlertDescription>The page you requested does not exist.</AlertDescription>
        </div>
      </Alert>
      <Link to="/" className={cn(buttonVariants({ variant: 'default' }), 'w-fit')}>Back to dashboard</Link>
    </div>
  );
}

const navGroups = [
  {
    label: 'Start',
    links: [
      { href: '/', label: 'Dashboard', icon: CircleGauge },
      { href: '/setups', label: 'Setup Guides', icon: BookOpen },
      { href: '/sync-tool', label: 'Sync registry', icon: RefreshCw }
    ]
  },
  {
    label: 'Roster',
    links: [
      { href: '/roster/characters', label: 'Characters', icon: Users },
      { href: '/roster/weapons', label: 'Weapons', icon: Swords },
      { href: '/roster/summons', label: 'Summons', icon: Sparkles }
    ]
  },
  {
    label: 'Build',
    links: [
      { href: '/grids', label: 'Grids', icon: Grid2X2 },
      { href: '/teams', label: 'Teams', icon: Boxes },
      { href: '/readiness', label: 'Readiness', icon: CheckCircle2 }
    ]
  },
  {
    label: 'Routine',
    links: [{ href: '/recurring-tasks', label: 'Tasks', icon: ClipboardCheck }]
  },
  {
    label: 'Output & Safety',
    links: [
      { href: '/export', label: 'Export', icon: Download },
      { href: '/backup', label: 'Backup', icon: Shield },
      { href: '/profile', label: 'Profile', icon: UserCircle2 }
    ]
  }
] as const;

function BrandMark() {
  return (
    <span aria-hidden="true" className="flex size-9 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
      <Zap className="size-5" />
    </span>
  );
}

function Navigation({ pathname, onNavigate, id }: { pathname: string; onNavigate?: () => void; id?: string }) {
  const isActive = (href: string) => pathname === href || (href !== '/' && pathname.startsWith(`${href}/`));

  return (
    <nav id={id} aria-label="Primary navigation" className="space-y-6">
      {navGroups.map((group) => (
        <div key={group.label} className="space-y-2">
          <h2 className="px-3 font-mono text-[0.65rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground">{group.label}</h2>
          <div className="space-y-1">
            {group.links.map((link) => {
              const active = isActive(link.href);
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  to={link.href}
                  className="app-nav-link flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium"
                  data-active={active}
                  aria-current={active ? 'page' : undefined}
                  onClick={onNavigate}
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.8} />
                  <span>{link.label}</span>
                  {active && <ChevronRight aria-hidden="true" className="ml-auto size-3.5 text-primary" />}
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function RootLayout() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const location = useLocation();
  const matches = useMatches();

  useEffect(() => { document.documentElement.dataset.hydrated = 'true'; }, []);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('mikhagbf-theme');
    if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
    else if (savedTheme === 'skyfall') setTheme('dark');
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    window.localStorage.setItem('mikhagbf-theme', theme);
  }, [theme]);

  useEffect(() => {
    if (isPublicPagePath(location.pathname) || isAuthenticationEntryPath(location.pathname)) return;
    const revalidate = async () => {
      const response = await fetch('/api/auth/session', { cache: 'no-store' });
      if (response.status === 401) window.location.replace(authEntryHref(currentPath(location.pathname, location.searchStr)));
    };
    const onPageShow = () => { void revalidate(); };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [location.pathname, location.searchStr]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try { await fetch('/api/auth/logout', { method: 'POST' }); }
    finally { window.location.href = '/landing'; }
  };

  const dashboardMatch = matches.find((match) => match.routeId === '/');
  const isLoggedOutDashboard = location.pathname === '/' && (dashboardMatch?.loaderData as { authState?: string } | undefined)?.authState === 'unauthenticated';
  const isAuthShell = isLoggedOutDashboard || location.pathname === '/login' || location.pathname === '/welcome' || location.pathname === '/landing' || location.pathname.startsWith('/share/') || location.pathname.startsWith('/gbf/') || location.pathname === '/gbf';

  const content = isAuthShell ? (
    <div className="min-h-screen bg-background text-foreground">
      <main className={location.pathname === '/landing' || isLoggedOutDashboard ? '' : 'mx-auto max-w-3xl px-4 py-8 sm:px-6'}><Outlet /></main>
    </div>
  ) : (
    <div className="min-h-screen bg-background text-foreground">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[90rem] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation menu" />}><Menu /></SheetTrigger>
              <SheetContent side="left" className="w-72 border-r border-border bg-sidebar p-0">
                <SheetHeader className="border-b border-sidebar-border px-5 py-4 text-left">
                  <SheetTitle className="flex items-center gap-3"><BrandMark /> Mikhagbf</SheetTitle>
                  <SheetDescription>Roster planning workspace</SheetDescription>
                </SheetHeader>
                <div className="overflow-y-auto px-3 py-5"><Navigation pathname={location.pathname} onNavigate={() => setMobileNavOpen(false)} /></div>
              </SheetContent>
            </Sheet>
            <Link to="/" className="flex min-w-0 items-center gap-3 rounded-lg px-1 py-1" aria-label="Mikhagbf dashboard">
              <BrandMark />
              <span className="min-w-0"><span className="block truncate text-base font-semibold tracking-tight sm:text-lg">Mikhagbf</span><span className="hidden font-mono text-[0.65rem] uppercase tracking-[0.12em] text-muted-foreground sm:block">GBF roster workspace</span></span>
            </Link>
          </div>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" size="sm" className="gap-2" onClick={() => setTheme((prev) => prev === 'light' ? 'dark' : 'light')} aria-label="Toggle color theme">
              {theme === 'light' ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
              <span className="hidden sm:inline">{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
            </Button>
            <Link to="/profile" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'gap-2')} aria-label="Profile"><UserCircle2 /><span className="hidden sm:inline">Profile</span></Link>
            <Button variant="ghost" size="sm" onClick={handleLogout} disabled={loggingOut}><LogOut /><span className="hidden sm:inline">{loggingOut ? 'Signing out…' : 'Log out'}</span></Button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-[90rem] gap-6 px-4 py-6 sm:px-6 lg:gap-10 lg:px-8">
        <aside className="hidden w-60 shrink-0 lg:block">
          <div className="sticky top-24 rounded-xl border border-sidebar-border bg-sidebar/70 p-3"><Navigation id="primary-navigation" pathname={location.pathname} /></div>
        </aside>
        <main id="main-content" className="app-page min-w-0 flex-1"><Outlet /></main>
      </div>
      <footer className="border-t border-border/70 bg-background py-7 text-sm text-muted-foreground">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8"><p>© 2026 Mikhagbf Roster Manager</p><p className="font-mono text-[0.65rem] uppercase tracking-[0.1em]">Private roster planning · structured exports · user-owned data</p></div>
      </footer>
    </div>
  );

  return (
    <html data-hydrated="false">
      <head><HeadContent /></head>
      <body><TooltipProvider>{content}</TooltipProvider><Scripts /></body>
    </html>
  );
}
