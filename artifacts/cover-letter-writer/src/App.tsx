import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import Writer from '@/pages/Writer';

const Admin = lazy(() => import('@/pages/Admin'));

function PageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = pathname === '/admin' ? 'Admin · Cover Letter Writer' : 'Cover Letter Writer · Your private writing space';
    document.querySelector('meta[name="robots"]')?.setAttribute('content', pathname === '/admin' ? 'noindex, nofollow' : 'index, follow');
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="app" style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div className="card empty" style={{ maxWidth: 380 }}>
        <h3>This page does not exist</h3>
        <p style={{ marginBottom: 16 }}>The writing desk is one tap away.</p>
        <Link to="/" className="btn btn-primary" data-testid="link-home">Open the writer</Link>
      </div>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <PageTitle />
      <Routes>
        <Route path="/" element={<Writer />} />
        <Route
          path="/admin"
          element={
            <Suspense fallback={<div className="app"><div className="desk"><div className="skel" style={{ height: 200, marginTop: 40 }} /></div></div>}>
              <Admin />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
