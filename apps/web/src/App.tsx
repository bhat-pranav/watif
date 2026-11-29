import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { Splash } from './components/Splash';
import { APP_NAME, Welcome } from './routes/Welcome';
import { useStore } from './store';

export { APP_NAME };

// Everything but the landing screen loads on demand to keep the first load small.
const AddCourse = lazy(() => import('./routes/AddCourse').then((m) => ({ default: m.AddCourse })));
const AddCourseManual = lazy(() =>
  import('./routes/AddCourseManual').then((m) => ({ default: m.AddCourseManual })),
);
const AddPaste = lazy(() => import('./routes/AddPaste').then((m) => ({ default: m.AddPaste })));
const CourseDetail = lazy(() =>
  import('./routes/CourseDetail').then((m) => ({ default: m.CourseDetail })),
);
const ImportReview = lazy(() =>
  import('./routes/ImportReview').then((m) => ({ default: m.ImportReview })),
);
const Privacy = lazy(() => import('./routes/Privacy').then((m) => ({ default: m.Privacy })));
const Settings = lazy(() => import('./routes/Settings').then((m) => ({ default: m.Settings })));
const ShareView = lazy(() => import('./routes/ShareView').then((m) => ({ default: m.ShareView })));
const TermDashboard = lazy(() =>
  import('./routes/TermDashboard').then((m) => ({ default: m.TermDashboard })),
);

export function App() {
  const ready = useStore((s) => s.ready);
  const theme = useStore((s) => s.settings.theme);
  useEffect(() => {
    void useStore
      .getState()
      .hydrate()
      .then(() => {
        // Ask the browser not to evict our data; ignored where unsupported.
        void navigator.storage?.persist?.();
      });
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  if (!ready) return <Splash />;
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/" element={<Welcome />} />
        <Route path="/s" element={<ShareView />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route element={<AppShell />}>
          <Route path="/t/:termId" element={<TermDashboard />} />
          <Route path="/t/:termId/add" element={<AddCourse />} />
          <Route path="/t/:termId/add/manual" element={<AddCourseManual />} />
          <Route path="/t/:termId/add/paste" element={<AddPaste />} />
          <Route path="/t/:termId/add/review" element={<ImportReview />} />
          <Route path="/t/:termId/c/:courseId" element={<CourseDetail />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
