import { useEffect } from 'react';
import { Route, Routes } from 'react-router';
import { AppShell } from './components/AppShell';
import { AddCourse } from './routes/AddCourse';
import { AddCourseManual } from './routes/AddCourseManual';
import { AddPaste } from './routes/AddPaste';
import { CourseDetail } from './routes/CourseDetail';
import { ImportReview } from './routes/ImportReview';
import { Settings } from './routes/Settings';
import { TermDashboard } from './routes/TermDashboard';
import { APP_NAME, Welcome } from './routes/Welcome';
import { useStore } from './store';

export { APP_NAME };

export function App() {
  const ready = useStore((s) => s.ready);
  useEffect(() => {
    void useStore.getState().hydrate();
  }, []);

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
