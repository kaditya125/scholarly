import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import SiteHeader from './SiteHeader';
import Hero from './Hero';

/**
 * The top of the landing page as HTML, for scripts/boot-screen.ts. Build time only: never import it from the app.
 * The wrapper repeats Landing.tsx's own, so nothing moves when the real page takes over.
 */
export function renderLandingFirstScreen(): string {
  return renderToStaticMarkup(
    <MemoryRouter>
      <div className="min-h-screen bg-white dark:bg-[#131314] text-slate-900 dark:text-white antialiased">
        <SiteHeader />
        <main className="relative z-10">
          <Hero />
        </main>
      </div>
    </MemoryRouter>,
  );
}
