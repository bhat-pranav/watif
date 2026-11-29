import { useEffect } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { AddCourse } from './routes/AddCourse';
import { AddCourseManual } from './routes/AddCourseManual';
import { AddPaste } from './routes/AddPaste';
import { CourseDetail } from './routes/CourseDetail';
import { ImportReview } from './routes/ImportReview';
import { Privacy } from './routes/Privacy';
import { Settings } from './routes/Settings';
import { ShareView } from './routes/ShareView';
import { TermDashboard } from './routes/TermDashboard';
import { APP_NAME, Welcome } from './routes/Welcome';
import { useStore } from './store';

export { APP_NAME };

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

  if (!ready) {
    return (
      <main className="p-6" aria-busy="true">
        Loading…
      </main>
    );
  }
  return (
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
  );
}
