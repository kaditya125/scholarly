import { Link } from 'react-router-dom';
import { ArrowLeft, Compass, Home } from 'lucide-react';
import SiteHeader from '../components/landing/SiteHeader';
import SiteFooter from '../components/landing/SiteFooter';
import { useAuth } from '../lib/AuthContext';
import { useSeo } from '../lib/useSeo';

export default function NotFound() {
  const { user } = useAuth();

  useSeo({
    title: 'Page not found — Sadhya',
    description: 'The page you are looking for does not exist on Sadhya.',
  });

  return (
    <div className="min-h-screen flex flex-col bg-[#faf9f5] dark:bg-[#0f0f10] text-slate-900 dark:text-white">
      <SiteHeader />

      <main className="flex-1 flex items-center justify-center px-5 py-24 sm:py-32">
        <div
          className="relative w-full max-w-xl rounded-2xl border border-slate-200/90 dark:border-white/10 bg-white dark:bg-[#161618] p-7 sm:p-10 shadow-sm overflow-hidden"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0, transparent 31px, rgba(148,163,184,0.14) 31px, rgba(148,163,184,0.14) 32px)',
          }}
        >
          {/* Notebook lime margin rule */}
          <span
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-6 sm:left-8 w-[2px] bg-[#c8e558]/70 dark:bg-[#c8e558]/40"
          />

          <div className="pl-5 sm:pl-6">
            <p className="font-hand text-xl sm:text-2xl text-[#6ca855] dark:text-[#c8e558] -rotate-1 inline-block">
              Arre, ye page nahi mila!
            </p>
            <h1 className="mt-2 text-5xl sm:text-6xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
              404
            </h1>
            <h2 className="mt-3 text-lg sm:text-xl font-semibold text-slate-900 dark:text-white">
              This page isn&rsquo;t in our notebook
            </h2>
            <p className="mt-2 text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              The link may have moved, been typed incorrectly, or is not available yet. Head back to
              Sadhya and pick up where you left off.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/dashboard' : '/'}
                className="inline-flex items-center gap-2 rounded-xl bg-[#c8e558] hover:bg-[#b8d448] px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors"
              >
                <Home className="h-4 w-4" />
                {user ? 'Go to dashboard' : 'Back to home'}
              </Link>
              <Link
                to="/help"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              >
                <Compass className="h-4 w-4" />
                Help centre
              </Link>
              <button
                type="button"
                onClick={() => window.history.back()}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Go back
              </button>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
