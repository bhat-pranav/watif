/**
 * The Welcome heading and intro. Splash shows it before the app is ready, in the same place, so
 * it is the Largest Contentful Paint and nothing shifts when the real screen arrives. index.html
 * holds an identical static copy that paints before any script runs; keep the three in sync.
 */
export const TAGLINE = 'Your grades stay on this device.';
export const BLURB =
  'See your course and term averages, and what you need on the rest to hit your target.';

export function Intro() {
  return (
    <>
      <h1 className="text-3xl font-bold">WatIf</h1>
      <p className="text-neutral-600">{TAGLINE}</p>
      <p className="text-neutral-600">{BLURB}</p>
    </>
  );
}

export function Splash() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-6 pt-16" aria-busy="true">
      <Intro />
    </main>
  );
}
