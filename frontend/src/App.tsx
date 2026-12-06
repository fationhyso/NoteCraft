import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import PageView from './components/PageView';
import { LoadingScreen } from './components/ui';
import WorkspaceLayout from './components/WorkspaceLayout';
import { useAuth } from './context/AuthContext';

const Login = lazy(() => import('./pages/Login'));
const Home = lazy(() => import('./pages/Home'));
const Library = lazy(() => import('./pages/Library'));
const CalendarPage = lazy(() => import('./pages/CalendarPage'));
const Trash = lazy(() => import('./pages/Trash'));
const Settings = lazy(() => import('./pages/Settings'));

function Protected() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  return user ? <WorkspaceLayout /> : <Navigate to="/login" replace />;
}

function PageRoute() {
  const id = Number(useParams().id);
  return Number.isInteger(id) && id > 0 ? <PageView key={id} id={id} /> : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Login createAccount />} />
        <Route element={<Protected />}>
          <Route index element={<Home />} />
          <Route path="p/:id" element={<PageRoute />} />
          <Route path="library" element={<Library />} />
          <Route path="calendar" element={<CalendarPage />} />
          <Route path="trash" element={<Trash />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="/app/*" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
