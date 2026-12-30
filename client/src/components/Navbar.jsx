import { useContext, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Compass, FileText, Bookmark, MessageSquare, LogOut, Upload, Menu, X, ShieldCheck, Code2 } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import NotificationBell from './NotificationBell';
import PeervoMark from './PeervoMark';
import { getMediaUrl } from '../utils/urlHelper';
import { checkIsAdmin } from '../utils/admin';

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/notes', label: 'Course Notes', icon: FileText },
  { to: '/bookmarks', label: 'Bookmarks', icon: Bookmark },
  { to: '/chat', label: 'Chat & AI', icon: MessageSquare },
  { to: '/playground', label: 'Code Playground', icon: Code2, badge: 'NEW' },
  { to: '/upload-note', label: 'Upload Note', icon: Upload },
];

function Brand({ onClick }) {
  return (
    <Link to="/" onClick={onClick} className="inline-flex items-center gap-3 rounded-xl" aria-label="Peervo home">
      <PeervoMark className="h-11 w-11" />
      <span className="flex flex-col leading-tight">
        <span className="text-[23px] font-extrabold tracking-[-0.055em] text-ink">Peervo</span>
        <span className="text-[10px] font-semibold tracking-wide text-muted">Student workspace</span>
      </span>
    </Link>
  );
}

function NavigationLinks({ isAdmin, onNavigate }) {
  const { pathname } = useLocation();
  const items = isAdmin ? [...links, { to: '/admin', label: 'Admin', icon: ShieldCheck }] : links;
  return (
    <div className="space-y-1">
      {items.map(({ to, label, icon: Icon, badge }) => {
        const active = pathname === to || (to === '/dashboard' && pathname === '/');
        return (
          <Link key={to} to={to} onClick={onNavigate} aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${active
              ? 'bg-primary text-on-primary shadow-md'
              : 'text-muted hover:bg-panel hover:text-ink'}`}>
            <Icon className="h-5 w-5 shrink-0" />
            <span className="flex-1">{label}</span>
            {badge && (
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-extrabold tracking-wider ${active ? 'bg-white/20 text-white' : 'bg-emerald-500/10 text-emerald-600'}`}>
                {badge}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}

function AccountActions({ user, onNavigate, onLogout }) {
  const { pathname } = useLocation();
  const profileActive = pathname.startsWith('/profile');
  return (
    <div className="space-y-2 border-t border-line pt-4">
      <Link to={`/profile/${user._id}`} onClick={onNavigate} aria-current={profileActive ? 'page' : undefined}
        className={`flex items-center gap-3 rounded-xl p-2 transition ${profileActive ? 'bg-panel' : 'hover:bg-panel'}`}>
        {user.profilePic ? (
          <img src={getMediaUrl(user.profilePic)} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover border border-line" />
        ) : (
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary font-bold">
            {user.name?.charAt(0) || 'U'}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate text-sm font-bold text-ink">{user.name || 'Student'}</span>
          <span className="block text-xs text-muted">View profile</span>
        </span>
      </Link>
      <button onClick={onLogout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted hover:bg-rose-500/10 hover:text-rose-600 transition">
        <LogOut className="h-5 w-5" /> Sign out
      </button>
    </div>
  );
}

export default function Navbar() {
  const { user, logout } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [openLocation, setOpenLocation] = useState(null);
  const menuOpen = openLocation === location.key;
  const closeMenu = () => setOpenLocation(null);
  const isAdmin = checkIsAdmin(user);
  const signOut = () => {
    closeMenu();
    logout();
    navigate(isAdmin ? '/admin/login' : '/login');
  };

  if (!user) {
    return (
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-xl">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-8">
          <Brand />
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-xl px-3 py-2 text-sm font-semibold text-ink hover:bg-panel">Student Sign in</Link>
            <Link to="/admin/login" className="rounded-xl px-3 py-2 text-sm font-semibold text-muted hover:bg-panel hover:text-ink">Admin</Link>
            <Link to="/register" className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:bg-primary-strong">Get started</Link>
          </div>
        </div>
      </header>
    );
  }

  return (
    <>
      <aside className="sticky top-0 z-40 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 pt-6 pb-5"><Brand /></div>
        <nav aria-label="Main navigation" className="flex min-h-0 flex-1 flex-col px-3">
          <div className="relative pb-5"><NotificationBell sidebar /></div>
          <p className="px-3 pb-2 text-[11px] font-bold uppercase tracking-widest text-muted">Workspace</p>
          <div className="min-h-0 overflow-y-auto pb-2"><NavigationLinks isAdmin={isAdmin} /></div>
        </nav>
        <div className="px-3 pb-4"><AccountActions user={user} onLogout={signOut} /></div>
      </aside>

      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-xl lg:hidden">
        <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6">
          <Brand onClick={closeMenu} />
          <div className="flex items-center gap-2">
            <NotificationBell />
            <button onClick={() => setOpenLocation(menuOpen ? null : location.key)}
              aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={menuOpen} aria-controls="mobile-navigation"
              className="rounded-xl p-2 text-ink hover:bg-panel">
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav id="mobile-navigation" aria-label="Main navigation" className="max-h-[calc(100dvh-4rem)] space-y-4 overflow-y-auto border-t border-line px-4 py-4">
            <NavigationLinks isAdmin={isAdmin} onNavigate={closeMenu} />
            <AccountActions user={user} onNavigate={closeMenu} onLogout={signOut} />
          </nav>
        )}
      </header>
    </>
  );
}
