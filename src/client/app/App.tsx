import { lazy, Suspense } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router';
import { Loading } from '../components/PageState.tsx';
import { carry } from '../components/urlFilters.ts';
import { OverviewPage } from '../features/overview/OverviewPage.tsx';
import { ReportPage } from '../features/report/ReportPage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { UploadPage } from '../features/upload/UploadPage.tsx';
import { usePageTitle } from '../lib/usePageTitle.ts';

// The chart library is the biggest part of the bundle: load it only on the fridge page.
const FridgePage = lazy(() =>
  import('../features/fridge/FridgePage.tsx').then((module) => ({ default: module.FridgePage })),
);

const LINKS = [
  { to: '/', label: 'Fridges', icon: 'fridges' },
  { to: '/upload', label: 'Upload', icon: 'upload' },
  { to: '/report', label: 'Report', icon: 'report' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
] as const;

const iconProps = {
  viewBox: '0 0 24 24',
  className: 'size-5',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

function NavIcon({ name }: { name: (typeof LINKS)[number]['icon'] }) {
  if (name === 'fridges') {
    return (
      <svg {...iconProps}>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M5 11h14M9 7v2M9 15v2" />
      </svg>
    );
  }
  if (name === 'upload') {
    return (
      <svg {...iconProps}>
        <path d="M12 16V5M8 8.5 12 4.5 16 8.5" />
        <path d="M5 16.5V19a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-2.5" />
      </svg>
    );
  }
  if (name === 'report') {
    return (
      <svg {...iconProps}>
        <path d="M7 3.5h7l5 5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z" />
        <path d="M14 3.5V9h5.5M8.5 13h7M8.5 16.5h5" />
      </svg>
    );
  }
  return (
    <svg {...iconProps}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M5.8 5.8l1.4 1.4M16.8 16.8l1.4 1.4M18.2 5.8l-1.4 1.4M7.2 16.8l-1.4 1.4" />
    </svg>
  );
}

function NotFound() {
  usePageTitle('Page not found');
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-semibold tracking-tight">Page not found</h1>
      <p className="mt-2 text-sm text-slate-600">This page does not exist.</p>
    </div>
  );
}

export function App() {
  const { pathname, search } = useLocation();
  // The overview and a fridge page share the dates and filters in the URL. Every way to all
  // fridges (this link, the menu, the phone button, "← All fridges") hands them on, including
  // from the overview itself. "Back to last 7 days" by the dates is the way to reset them.
  // The report shares the dates and branch with them (not the colour or which times it lists),
  // so those travel between the two as well.
  const isOverview = pathname === '/' || pathname.startsWith('/fridges/');
  const isReport = pathname === '/report';
  const fridgesTo = isOverview ? `/${search}` : isReport ? `/${carry(search)}` : '/';
  const reportTo = isReport
    ? `/report${search}`
    : isOverview
      ? `/report${carry(search)}`
      : '/report';
  const links = LINKS.map((link) =>
    link.to === '/'
      ? { ...link, to: fridgesTo }
      : link.to === '/report'
        ? { ...link, to: reportTo }
        : link,
  );
  return (
    <div className="min-h-dvh bg-slate-100 text-slate-900 antialiased pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0 print:bg-white print:pb-0">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-30 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link
            to={fridgesTo}
            className="-mx-1.5 flex items-center gap-2 rounded-lg px-1.5 py-1 font-semibold tracking-tight hover:bg-slate-100"
          >
            <span
              aria-hidden
              className="grid size-7 place-items-center rounded-lg bg-slate-900 text-xs font-bold text-white"
            >
              S
            </span>
            Squanchy
            <span className="hidden font-normal text-slate-600 sm:inline">Fridges</span>
          </Link>
          <nav className="hidden gap-1 md:flex">
            {links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end
                className={({ isActive }) =>
                  `rounded-full px-3 py-1.5 text-sm font-medium ${
                    isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                  }`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-5 outline-none md:py-8">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/upload" element={<UploadPage />} />
            <Route path="/fridges/:id" element={<FridgePage />} />
            <Route path="/report" element={<ReportPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-4 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden">
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                isActive ? 'text-slate-900' : 'text-slate-600'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`rounded-xl p-1 ${isActive ? 'bg-slate-100' : ''}`}>
                  <NavIcon name={link.icon} />
                </span>
                {link.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
