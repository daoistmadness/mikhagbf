import React, { useState, useEffect } from 'react';
import { createRootRoute, Link, Outlet, useLocation } from '@tanstack/react-router';

export const Route = createRootRoute({
  component: RootLayout
});

const navGroups = [
  {
    label: 'Start',
    links: [
      { href: '/', label: 'Dashboard' },
      { href: '/setup', label: 'Setup' },
      { href: '/sync-tool', label: 'Sync' }
    ]
  },
  {
    label: 'Roster',
    links: [
      { href: '/roster/characters', label: 'Characters' },
      { href: '/roster/weapons', label: 'Weapons' },
      { href: '/roster/summons', label: 'Summons' }
    ]
  },
  {
    label: 'Build',
    links: [
      { href: '/grids', label: 'Grids' },
      { href: '/teams', label: 'Teams' },
      { href: '/readiness', label: 'Readiness' }
    ]
  },
  {
    label: 'Routine',
    links: [{ href: '/recurring-tasks', label: 'Tasks' }]
  },
  {
    label: 'Output & Safety',
    links: [
      { href: '/export', label: 'Export' },
      { href: '/backup', label: 'Backup' },
      { href: '/profile', label: 'Profile' }
    ]
  }
];

function RootLayout() {
  const [theme, setTheme] = useState<'fantasy' | 'night'>('fantasy');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'fantasy' ? 'night' : 'fantasy'));
  };

  const isActive = (href: string) => {
    return location.pathname === href || (href !== '/' && location.pathname.startsWith(`${href}/`));
  };

  const isAuthShell = location.pathname === '/login' || location.pathname === '/welcome' || location.pathname === '/landing' || location.pathname.startsWith('/share/');

  if (isAuthShell) {
    return (
      <div className="min-h-screen bg-base-100 text-base-content font-sans">
        <main className="mx-auto max-w-5xl px-4 py-8">
          <Outlet />
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-base-100 text-base-content font-sans">
      <header className="sticky top-0 z-30 flex h-16 w-full justify-center bg-base-100/90 text-base-content backdrop-blur transition-shadow border-b border-base-200">
        <div className="navbar w-full max-w-7xl px-4">
          <div className="flex-1 items-center gap-2">
            <button
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle Navigation Menu"
              className="btn btn-ghost btn-square lg:hidden"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <Link to="/" className="btn btn-ghost text-lg font-bold">
              GBF Account Manager
            </Link>
            <span className="badge badge-secondary badge-sm hidden sm:inline-flex">TanStack Start</span>
          </div>

          <div className="flex-none items-center gap-3">
            <button onClick={toggleTheme} className="btn btn-ghost btn-sm font-normal">
              {theme === 'fantasy' ? '🌙 Dark' : '☀️ Light'}
            </button>
            <Link to="/login" className="btn btn-outline btn-sm">
              Account
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-[calc(100vh-4rem)] gap-8 py-6">
          <aside className="hidden w-64 shrink-0 lg:block">
            <nav className="sticky top-20 space-y-6">
              {navGroups.map((group) => (
                <div key={group.label} className="space-y-1">
                  <h3 className="px-3 text-xs font-semibold uppercase tracking-wider text-base-content/50">
                    {group.label}
                  </h3>
                  <div className="space-y-0.5">
                    {group.links.map((link) => (
                      <Link
                        key={link.href}
                        to={link.href}
                        className={`flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                          isActive(link.href)
                            ? 'bg-primary text-primary-content font-bold'
                            : 'hover:bg-base-200 text-base-content/80'
                        }`}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                </div>
              ))}
            </nav>
          </aside>

          <main className="min-w-0 flex-1">
            <Outlet />
          </main>
        </div>
      </div>

      <footer className="border-t border-base-200 bg-base-100 py-8 text-center text-xs text-base-content/60">
        <div className="mx-auto max-w-7xl px-4">
          <p>© Granblue Fantasy Account Manager — TanStack Start + React + D1</p>
        </div>
      </footer>
    </div>
  );
}
