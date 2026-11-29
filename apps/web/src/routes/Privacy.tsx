import { Link } from 'react-router';

export function Privacy() {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">Privacy</h1>
      <p>
        WatIf has no server and no accounts. Everything you enter stays in your browser on this
        device. We have no copy of your grades and could not read them if we wanted to.
      </p>

      <section aria-labelledby="stored" className="flex flex-col gap-1">
        <h2 id="stored" className="font-semibold">
          What is stored, on your device only
        </h2>
        <ul className="list-disc pl-5">
          <li>
            Your terms, courses, components, scores and settings, in your browser&apos;s IndexedDB.
          </li>
          <li>The date of your last backup, in local storage.</li>
          <li>The app&apos;s own files, cached by a service worker so it works offline.</li>
        </ul>
      </section>

      <section aria-labelledby="not-collected" className="flex flex-col gap-1">
        <h2 id="not-collected" className="font-semibold">
          What is not collected
        </h2>
        <p>
          Everything else. No analytics, no cookies, no trackers, no third-party scripts, fonts or
          CDNs. After the app loads, it makes no network requests that carry your data.
        </p>
      </section>

      <section aria-labelledby="sharing" className="flex flex-col gap-1">
        <h2 id="sharing" className="font-semibold">
          Share links
        </h2>
        <p>
          A share link holds a course&apos;s structure only: component names, weights and rules. It
          never contains scores. The code sits after the <code>#</code> in the link, which browsers
          never send to a server.
        </p>
      </section>

      <section aria-labelledby="outlines" className="flex flex-col gap-1">
        <h2 id="outlines" className="font-semibold">
          Outline files
        </h2>
        <p>
          An outline HTML file you choose is read and parsed in your browser, then discarded. Only
          the extracted structure is saved, on your device.
        </p>
      </section>

      <section aria-labelledby="control" className="flex flex-col gap-1">
        <h2 id="control" className="font-semibold">
          Your control
        </h2>
        <p>
          Export a backup or delete everything, including cached files, from{' '}
          <Link className="underline" to="/settings">
            Settings
          </Link>
          . Browsers can clear site data on their own, so back up before switching phones. WatIf is
          open source under the MIT licence, so you can check these claims in the code.
        </p>
      </section>

      <p className="text-xs text-neutral-600">
        Not affiliated with or endorsed by the University of Waterloo. WatIf estimates; your
        instructor&apos;s grading is final.
      </p>
      <Link className="underline" to="/">
        Back to WatIf
      </Link>
    </main>
  );
}
