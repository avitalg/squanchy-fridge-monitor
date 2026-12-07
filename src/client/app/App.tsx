import { lazy, Suspense } from 'react';
import { NavLink, Route, Routes } from 'react-router';
import { Loading } from '../components/PageState.tsx';
import { OverviewPage } from '../features/overview/OverviewPage.tsx';
import { ReportPage } from '../features/report/ReportPage.tsx';
import { SettingsPage } from '../features/settings/SettingsPage.tsx';
import { UploadPage } from '../features/upload/UploadPage.tsx';

// The chart library is the biggest part of the bundle: load it only on the fridge page.
const FridgePage = lazy(() =>
  import('../features/fridge/FridgePage.tsx').then((module) => ({ default: module.FridgePage })),
);

const LINKS = [
  { to: '/', label: 'Fridges' },
  { to: '/upload', label: 'Upload' },
  { to: '/report', label: 'Report' },
  { to: '/settings', label: 'Settings' },
];

function NotFound() {
  return <p className="py-10 text-center text-slate-500">This page does not exist.</p>;
}

export function App() {
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'}`;

  return (
    <div className="min-h-dvh bg-slate-50 pb-16 text-slate-900 md:pb-0 print:bg-white print:pb-0">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <span className="font-bold">
            Squanchy Bakery <span className="font-normal text-slate-500">· Fridges</span>
          </span>
          <nav className="hidden gap-1 md:flex">
            {LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end className={linkClass}>
                {link.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-4 md:py-6">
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

      <nav className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden">
        {LINKS.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end
            className={({ isActive }) =>
              `py-3 text-center text-sm font-medium ${isActive ? 'text-slate-900' : 'text-slate-500'}`
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
