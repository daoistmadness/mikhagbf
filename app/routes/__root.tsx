import React, { useState, useEffect } from 'react';
import { createRootRoute, HeadContent, Link, Outlet, Scripts, redirect, useLocation, useMatches } from '@tanstack/react-router';
import type { ErrorComponentProps } from '@tanstack/react-router';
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
    if (!authenticated) {
      throw redirect({ href: authEntryHref(currentPath(location.pathname, location.searchStr)) });
    }
  },
  head: () => ({
    meta: [{ title: 'Mikhagbf — GBF Roster Manager' }]
  }),
  component: RootLayout,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound
});

function RouteError({ error, reset }: ErrorComponentProps) {
  const message = error instanceof Error ? error.message : 'The page could not be loaded.';
  const authRequired = /sign in|authentication required/i.test(message);

  return (
    <div className="mx-auto max-w-xl space-y-5 py-16">
      <div className="alert alert-error" role="alert">
        <div>
          <h1 className="font-bold">{authRequired ? 'Sign in required' : 'Page unavailable'}</h1>
          <p className="text-sm">{message}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link to={authRequired ? '/login' : '/'} className="btn btn-primary">
          {authRequired ? 'Sign in' : 'Back to dashboard'}
        </Link>
        <button type="button" className="btn btn-outline" onClick={() => reset()}>
          Try again
        </button>
      </div>
    </div>
  );
}

function RouteNotFound() {
  return (
    <div className="mx-auto max-w-xl space-y-5 py-16">
      <div className="alert" role="status">
        <div>
          <h1 className="font-bold">Page not found</h1>
          <p className="text-sm">The page you requested does not exist.</p>
        </div>
      </div>
      <Link to="/" className="btn btn-primary">Back to dashboard</Link>
    </div>
  );
}

const navGroups = [
  {
    label: 'Start',
    links: [
      { href: '/', label: 'Dashboard', icon: 'dashboard' },
      { href: '/setups', label: 'Setup Guides', icon: 'book' },
      { href: '/sync-tool', label: 'Sync registry', icon: 'sync' }
    ]
  },
  {
    label: 'Roster',
    links: [
      { href: '/roster/characters', label: 'Characters', icon: 'characters' },
      { href: '/roster/weapons', label: 'Weapons', icon: 'weapons' },
      { href: '/roster/summons', label: 'Summons', icon: 'summons' }
    ]
  },
  {
    label: 'Build',
    links: [
      { href: '/grids', label: 'Grids', icon: 'grid' },
      { href: '/teams', label: 'Teams', icon: 'teams' },
      { href: '/readiness', label: 'Readiness', icon: 'readiness' }
    ]
  },
  {
    label: 'Routine',
    links: [{ href: '/recurring-tasks', label: 'Tasks', icon: 'tasks' }]
  },
  {
    label: 'Output & Safety',
    links: [
      { href: '/export', label: 'Export', icon: 'export' },
      { href: '/backup', label: 'Backup', icon: 'backup' },
      { href: '/profile', label: 'Profile', icon: 'profile' }
    ]
  }
];

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    dashboard: 'M4 13h6V4H4v9Zm10 7h6v-9h-6v9ZM4 20h6v-3H4v3Zm10-11h6V4h-6v5Z',
    book: 'M5 4.5A2.5 2.5 0 0 1 7.5 2H20v17H7.5A2.5 2.5 0 0 0 5 21.5v-17ZM5 17h15',
    sync: 'M20 11a8 8 0 0 0-14.9-4L3 10m0 0V5m0 5h5M4 13a8 8 0 0 0 14.9 4L21 14m0 0v5m0-5h-5',
    characters: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
    weapons: 'm14.5 5.5 4-4 2 2-4 4M13 7l4 4m-8.5-1.5L3 15v6h6l5.5-5.5M6 18l3-3',
    summons: 'M12 3 9.5 8 4 8.8l4 3.8-1.2 5.5 5.2-2.8 5.2 2.8-1.2-5.5 4-3.8L14.5 8 12 3Z',
    grid: 'M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h6v6h-6v-6Z',
    teams: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 20a5 5 0 0 1 10 0m2 0a5 5 0 0 1 6-4.6',
    readiness: 'm12 3 7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Zm-3 8 2 2 4-4',
    tasks: 'M6 3h12v18H6V3Zm3 4h6M9 11h6M9 15h4',
    export: 'M12 3v11m0 0 4-4m-4 4-4-4M5 20h14',
    backup: 'M12 3a9 9 0 1 0 9 9M12 7v5l3 2',
    profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0'
  };

  return <svg aria-hidden="true" className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7"><path strokeLinecap="round" strokeLinejoin="round" d={paths[name] ?? paths.dashboard} /></svg>;
}

function BrandMark() {
  return <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary"><svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7"><path strokeLinecap="round" strokeLinejoin="round" d="M12 3 4 7v6c0 4 3 7 8 8 5-1 8-4 8-8V7l-8-4Zm0 4v10m-4-5h8" /></svg></span>;
}

function RootLayout() {
  const [theme, setTheme] = useState<'skyfall' | 'dark'>('skyfall');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const location = useLocation();
  const matches = useMatches();

  useEffect(() => {
    document.documentElement.dataset.hydrated = 'true';
  }, []);

  useEffect(() => {
    const savedTheme = window.localStorage.getItem('mikhagbf-theme');
    if (savedTheme === 'skyfall' || savedTheme === 'dark') setTheme(savedTheme);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('mikhagbf-theme', theme);
  }, [theme]);

  // A browser Back navigation may restore a private document from bfcache.
  // Revalidate the session when that happens before allowing it to remain usable.
  useEffect(() => {
    if (isPublicPagePath(location.pathname) || isAuthenticationEntryPath(location.pathname)) return;

    const revalidate = async () => {
      const response = await fetch('/api/auth/session', { cache: 'no-store' });
      if (response.status === 401) {
        window.location.replace(authEntryHref(currentPath(location.pathname, location.searchStr)));
      }
    };

    const onPageShow = () => { void revalidate(); };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [location.pathname, location.searchStr]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'skyfall' ? 'dark' : 'skyfall'));
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      window.location.href = '/landing';
    }
  };

  const isActive = (href: string) => {
    return location.pathname === href || (href !== '/' && location.pathname.startsWith(`${href}/`));
  };

  const dashboardMatch = matches.find((match) => match.routeId === '/');
  const isLoggedOutDashboard = location.pathname === '/' &&
    (dashboardMatch?.loaderData as { authState?: string } | undefined)?.authState === 'unauthenticated';
  const isAuthShell = isLoggedOutDashboard || location.pathname === '/login' || location.pathname === '/welcome' || location.pathname === '/landing' || location.pathname.startsWith('/share/') || location.pathname.startsWith('/gbf/') || location.pathname === '/gbf';

  const content = isAuthShell ? (
    <div className="min-h-screen bg-base-100 text-base-content">
      <main className={location.pathname === '/landing' || isLoggedOutDashboard ? '' : 'mx-auto max-w-3xl px-4 py-8 sm:px-6'}>
        <Outlet />
      </main>
    </div>
  ) : (
    <div className="min-h-screen bg-base-100 text-base-content">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <header className="sticky top-0 z-40 border-b border-base-300/70 bg-base-100/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[4.5rem] max-w-[90rem] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-controls="primary-navigation"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="btn btn-ghost btn-square lg:hidden"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <Link to="/" className="flex min-w-0 items-center gap-3 rounded-xl px-1 py-1" aria-label="Mikhagbf dashboard">
              <BrandMark />
              <span className="min-w-0"><span className="block truncate text-base font-semibold tracking-tight sm:text-lg">Mikhagbf</span><span className="hidden text-xs text-base-content/55 sm:block">GBF roster workspace</span></span>
            </Link>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={toggleTheme} className="btn btn-ghost btn-sm gap-2" aria-label="Toggle color theme">
              <span aria-hidden="true">{theme === 'skyfall' ? '◐' : '☼'}</span>
              <span className="hidden sm:inline">{theme === 'skyfall' ? 'Dark mode' : 'Skyfall mode'}</span>
            </button>
            <Link to="/profile" className="btn btn-outline btn-sm gap-2" aria-label="Profile">
              <span className="hidden sm:inline">Profile</span>
              <span className="sm:hidden" aria-hidden="true">◎</span>
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout} disabled={loggingOut}>{loggingOut ? 'Signing out…' : 'Log out'}</button>
          </div>
        </div>
      </header>

        <div className="mx-auto max-w-[90rem] px-4 sm:px-6 lg:px-8">
          <div className="flex min-h-[calc(100vh-4.5rem)] gap-6 py-6 lg:gap-10">
            <aside className={`${mobileNavOpen ? 'block' : 'hidden'} w-full shrink-0 lg:block lg:w-64`}>
              <nav id="primary-navigation" aria-label="Primary navigation" className="app-surface sticky top-24 space-y-6 p-3 lg:border-0 lg:bg-transparent lg:p-0">
                {navGroups.map((group) => (
                  <div key={group.label} className="space-y-2">
                    <h3 className="px-3 text-[0.7rem] font-bold uppercase tracking-[0.18em] text-base-content/45">
                      {group.label}
                    </h3>
                    <div className="space-y-1">
                      {group.links.map((link) => (
                        <Link
                          key={link.href}
                          to={link.href}
                          className="app-nav-link flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-base-content/72"
                          data-active={isActive(link.href)}
                          aria-current={isActive(link.href) ? 'page' : undefined}
                          onClick={() => setMobileNavOpen(false)}
                        >
                          <NavIcon name={link.icon} />
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                ))}
              </nav>
            </aside>

            <main id="main-content" className="app-page min-w-0 flex-1">
              <Outlet />
            </main>
          </div>
        </div>
      <footer className="border-t border-base-300/70 bg-base-100 py-8 text-sm text-base-content/55">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <p>© 2026 Mikhagbf Roster Manager</p>
          <p className="text-xs">Private roster planning · structured exports · user-owned data</p>
        </div>
      </footer>
    </div>
  );

  return (
    <html data-hydrated="false">
      <head>
        <HeadContent />
      </head>
      <body>{content}<Scripts /></body>
    </html>
  );
}
