import { lazy, Suspense, type ComponentType } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import PageView from './components/PageView';
import { LoadingScreen } from './components/ui';
import WorkspaceLayout from './components/WorkspaceLayout';
import { useAuth } from './context/AuthContext';

/**
 * Loads a part of the app on demand. After an update the old file names are gone, so a page
 * opened before the update cannot load them: reload once to pick up the new version.
 */
function load<T extends ComponentType>(importer: () => Promise<{ default: T }>) {
  return lazy(() => importer().then(
    (module) => { sessionStorage.removeItem('notecraft.reloaded'); return module; },
    (error) => {
      if (!sessionStorage.getItem('notecraft.reloaded')) {
        sessionStorage.setItem('notecraft.reloaded', '1');
        window.location.reload();
        return new Promise<never>(() => undefined);
      }
      throw error;
    },
  ));
}

const Login = load(() => import('./pages/Login'));
const Home = load(() => import('./pages/Home'));
const Library = load(() => import('./pages/Library'));
const CalendarPage = load(() => import('./pages/CalendarPage'));
const Trash = load(() => import('./pages/Trash'));
const Settings = load(() => import('./pages/Settings'));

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
