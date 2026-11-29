import { Link, NavLink, Outlet, useParams } from 'react-router';
import { useStore } from '../store';

const tab =
  'flex-1 py-3 text-center text-sm font-medium text-neutral-600 aria-[current=page]:text-neutral-950 aria-[current=page]:underline';

export function AppShell() {
  const { termId } = useParams();
  const fallback = useStore((s) => s.terms.find((t) => t.status === 'active')?.id);
  const id = termId ?? fallback;
  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-16">
      <Outlet />
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-10 mx-auto flex max-w-2xl border-t border-neutral-200 bg-white"
      >
        <NavLink to={id ? `/t/${id}` : '/'} end className={tab}>
          Term
        </NavLink>
        <NavLink to={id ? `/t/${id}/add` : '/'} className={tab}>
          Add
        </NavLink>
        <NavLink to="/settings" className={tab}>
          Settings
        </NavLink>
      </nav>
    </div>
  );
}

export function NotFound({ what }: { what: string }) {
  return (
    <main className="p-6">
      <p>{what} not found on this device.</p>
      <Link className="underline" to="/">
        Back to start
      </Link>
    </main>
  );
}
