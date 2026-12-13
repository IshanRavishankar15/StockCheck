import { useState } from 'react';
import { Boxes, ChartNoAxesCombined, ChevronDown, Layers3, LogOut, Menu, Package, Settings2, X } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Brand } from '../components/brand.jsx';
import { useAuth } from '../features/auth/auth-context.jsx';

const navigation = [
  { to: '/dashboard', label: 'Dashboard', icon: ChartNoAxesCombined },
  { to: '/products', label: 'Products', icon: Package },
  { to: '/categories', label: 'Categories', icon: Layers3 },
  { to: '/movements', label: 'Stock movements', icon: Boxes },
];

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('') || 'SC';
}

export function AppShell() {
  const { user, logout, isLoggingOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const location = useLocation();
  const pageName = navigation.find((item) => location.pathname === item.to || location.pathname.startsWith(`${item.to}/`))?.label ?? 'Workspace';

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
    } catch (error) {
      setLogoutError(error.message);
    }
  };

  return (
    <div className="app-frame">
      {menuOpen && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`app-sidebar${menuOpen ? ' is-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-topline">
          <Brand />
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={19} /></button>
        </div>
        <div className="workspace-switcher">
          <span className="workspace-mark" aria-hidden="true">{initials(user?.name)}</span>
          <span className="workspace-info"><strong>{user?.name}</strong><small>Personal workspace</small></span>
          <ChevronDown size={15} aria-hidden="true" />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav className="primary-nav">
          {navigation.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`} onClick={() => setMenuOpen(false)}>
              <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <span className="user-avatar">{initials(user?.name)}</span>
            <span className="user-info"><strong>{user?.name}</strong><small>{user?.email}</small></span>
            <button className="icon-button logout-button" onClick={handleLogout} disabled={isLoggingOut} aria-label="Sign out" title="Sign out">
              <LogOut size={17} />
            </button>
          </div>
          {logoutError && <p className="sidebar-error" role="alert">{logoutError}</p>}
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label="Open navigation menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="topbar-title"><span className="breadcrumb-root">Workspace</span><span className="breadcrumb-divider">/</span><strong>{pageName}</strong></div>
          <div className="topbar-actions">
            <span className="connection-indicator"><span aria-hidden="true" />Private workspace</span>
            <span className="topbar-avatar" aria-label={`Signed in as ${user?.name}`}>{initials(user?.name)}</span>
          </div>
        </header>
        <main className="workspace-content"><Outlet /></main>
        <footer className="workspace-footer"><span>StockCheck</span><span>Inventory clarity, every day.</span><Settings2 size={14} aria-hidden="true" /></footer>
      </div>
    </div>
  );
}
