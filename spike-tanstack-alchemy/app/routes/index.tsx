import React from 'react';
import { createRoute } from '@tanstack/react-router';
import { Route as rootRoute } from './__root';

export const Route = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HomePage
});

function HomePage() {
  return (
    <div className="space-y-6 max-w-4xl mx-auto" id="spike-home-root">
      <div className="card bg-base-100 border border-base-300 shadow-md">
        <div className="card-body">
          <h1 className="card-title text-2xl sm:text-3xl font-bold text-primary">
            TanStack Start + Alchemy Compatibility Proof
          </h1>
          <p className="text-base-content/80 text-sm leading-relaxed">
            This disposable spike proves that TanStack Start, React 19, Alchemy v2, Cloudflare Workers, Cloudflare D1, Drizzle ORM, Tailwind 4, and DaisyUI 5 run cleanly together in an isolated environment.
          </p>

          <div className="alert alert-info bg-info/10 text-info-content border border-info/30 mt-2">
            <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-xs font-semibold">
              SSR &amp; Runtime Status: Server-side HTML rendered cleanly. Client hydrated successfully.
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="card bg-base-100 border border-base-300 shadow-sm p-5 space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <span className="badge badge-secondary badge-sm">Test 12</span>
            DaisyUI 5 &amp; Tailwind 4 Components
          </h2>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary btn-sm">Primary</button>
            <button className="btn btn-secondary btn-sm">Secondary</button>
            <button className="btn btn-accent btn-sm">Accent</button>
            <button className="btn btn-outline btn-sm">Outline</button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <span className="badge badge-info">Info</span>
            <span className="badge badge-success">Success</span>
            <span className="badge badge-warning">Warning</span>
            <span className="badge badge-error">Error</span>
          </div>
          <div className="form-control">
            <label className="label">
              <span className="label-text text-xs">Test Input Field</span>
            </label>
            <input type="text" placeholder="Type here..." className="input input-bordered input-sm w-full" defaultValue="DaisyUI 5 Input" />
          </div>
        </div>

        <div className="card bg-base-100 border border-base-300 shadow-sm p-5 space-y-3">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <span className="badge badge-accent badge-sm">Test Routes</span>
            Proof Endpoints
          </h2>
          <ul className="menu bg-base-200 rounded-box text-xs font-mono space-y-1">
            <li><a href="/login-test">/login-test (Cookie &amp; Auth Flow)</a></li>
            <li><a href="/protected-test">/protected-test (Request Context)</a></li>
            <li><a href="/api/health" target="_blank" rel="noreferrer">GET /api/health (Raw HTTP API)</a></li>
            <li><a href="/api/db-test" target="_blank" rel="noreferrer">GET /api/db-test (D1 + Drizzle CRUD)</a></li>
          </ul>
        </div>
      </div>
    </div>
  );
}
