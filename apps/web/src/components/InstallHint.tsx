import { useEffect, useState } from 'react';

// Chromium fires this before showing its own install UI; not in lib.dom.
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}

const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** Install nudge. Installed apps are less likely to have their data evicted. No network. */
export function InstallHint() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null);
  const [standalone] = useState(isStandalone);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  if (standalone) return null;
  if (event) {
    return (
      <section aria-label="Install" className="flex flex-col gap-1">
        <h2 className="font-semibold">Install</h2>
        <p className="text-sm text-neutral-600">
          Install WatIf for offline use. Installed apps are less likely to lose their data.
        </p>
        <button
          className="self-start rounded border border-neutral-300 px-3 py-2 text-sm"
          onClick={() => {
            void event.prompt();
            setEvent(null);
          }}
        >
          Install app
        </button>
      </section>
    );
  }
  if (isIos()) {
    return (
      <section aria-label="Install" className="flex flex-col gap-1">
        <h2 className="font-semibold">Install</h2>
        <p className="text-sm text-neutral-600">
          In Safari, tap Share, then Add to Home Screen. Installed apps are less likely to lose
          their data.
        </p>
      </section>
    );
  }
  return null;
}
