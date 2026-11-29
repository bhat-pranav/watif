import { Route, Routes } from 'react-router';

export const APP_NAME = 'WatIf';

function Welcome() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-3xl font-bold">{APP_NAME}</h1>
      <p className="text-neutral-600">Your grades stay on this device.</p>
    </main>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Welcome />} />
    </Routes>
  );
}
