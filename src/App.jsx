import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  NotebookPen,
  UsersRound
} from 'lucide-react';
import { useRef, useState } from 'react';
import usePersistentScrollPosition from './hooks/usePersistentScrollPosition';
import etigesLogo from './assets/etiges-logo.png';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import GroupsPage from './pages/GroupsPage';
import JuryMembersPage from './pages/JuryMembersPage';
import StudentsPage from './pages/StudentsPage';
import GradesPage from './pages/GradesPage';
import ResultsPage from './pages/ResultsPage';
import BulletinsPage from './pages/BulletinsPage';

function Layout({ onLogout, children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const mainContentRef = useRef(null);
  const sidebarRef = useRef(null);
  const routeScrollKey = `${location.pathname}${location.search}${location.hash}`;

  usePersistentScrollPosition({
    storageKey: 'etiges:scroll:main-content',
    scopeKey: routeScrollKey,
    targetRef: mainContentRef
  });

  usePersistentScrollPosition({
    storageKey: 'etiges:scroll:window',
    scopeKey: routeScrollKey
  });

  usePersistentScrollPosition({
    storageKey: 'etiges:scroll:sidebar',
    scopeKey: 'app-sidebar',
    targetRef: sidebarRef,
    enabled: !sidebarHidden
  });

  const items = [
    {
      to: '/dashboard',
      label: 'Tableau de bord',
      icon: LayoutDashboard
    },
    {
      to: '/jury',
      label: 'Membres du jury',
      icon: FileText
    },
    {
      to: '/groupes',
      label: 'Gestion des groupes',
      icon: UsersRound
    },
    {
      to: '/etudiants',
      label: 'Gestion des étudiants',
      icon: GraduationCap
    },
    {
      to: '/notes',
      label: 'Saisie des notes',
      icon: NotebookPen
    },
    {
      to: '/resultats',
      label: 'Résultats et délibérations',
      icon: BookOpenCheck
    },
    {
      to: '/bulletins',
      label: 'Bulletins',
      icon: FileText
    }
  ];

  return (
    <div className={`shell ${sidebarHidden ? 'sidebar-hidden' : ''}`.trim()}>
      {!sidebarHidden && (
        <aside ref={sidebarRef} className="sidebar">
          <div className="sidebar-main">
            <div className="brand">
              <div className="brand-logo-shell">
                <img className="brand-logo" src={etigesLogo} alt="ETIGES" />
              </div>
              <div className="brand-copy">
                <h1>ETIGES Notes</h1>
                <span className="brand-copy__line" aria-hidden="true" />
              </div>
            </div>

            <button className="secondary-button sidebar-toggle-button" onClick={() => setSidebarHidden(true)}>
              <span className="sidebar-toggle-button__icon" aria-hidden="true">
                <ArrowLeft size={16} />
              </span>
              <span className="sidebar-toggle-button__copy">
                <strong>Masquer le menu</strong>
              </span>
            </button>

            <div className="sidebar-section-label">Navigation principale</div>
            <nav className="nav-list">
              {items.map(({ to, label, icon: Icon }) => (
                <button
                  key={to}
                  className={`nav-item ${location.pathname.startsWith(to) ? 'active' : ''}`}
                  onClick={() => navigate(to)}
                >
                  <span className="nav-item__icon" aria-hidden="true">
                    <Icon size={18} />
                  </span>
                  <span className="nav-item__copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="nav-item__marker" aria-hidden="true" />
                </button>
              ))}
            </nav>
          </div>

          <div className="sidebar-footer">
            <button className="danger-button" onClick={onLogout}>
              <LogOut size={16} /> Se déconnecter
            </button>
          </div>
        </aside>
      )}

      <main ref={mainContentRef} className="main-content">
        {sidebarHidden && (
          <button className="sidebar-reveal-button" onClick={() => setSidebarHidden(false)}>
            <span className="sidebar-reveal-button__icon" aria-hidden="true">
              <ArrowRight size={16} />
            </span>
            <span className="sidebar-reveal-button__copy">
              <strong>Réouvrir le menu</strong>
              <small>Retrouver les modules administratifs</small>
            </span>
          </button>
        )}
        {children}
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);

  const handleLogin = (nextUser) => {
    setUser(nextUser);
  };

  const handleLogout = () => {
    setUser(null);
  };

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  return (
    <Layout onLogout={handleLogout}>
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/jury" element={<JuryMembersPage />} />
        <Route path="/groupes" element={<GroupsPage />} />
        <Route path="/etudiants" element={<StudentsPage />} />
        <Route path="/notes" element={<GradesPage />} />
        <Route path="/resultats" element={<ResultsPage />} />
        <Route path="/bulletins" element={<BulletinsPage />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Layout>
  );
}
