import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { errMsg } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout() {
  const { user, logout, hasRole, becomeHost } = useAuth();
  const navigate = useNavigate();
  const onBecomeHost = async () => {
    try { await becomeHost(); navigate('/host'); } catch (e) { alert(errMsg(e)); }
  };
  return (
    <>
      <header className="nav">
        <Link to="/" className="brand">ParkShare</Link>
        <nav>
          <NavLink to="/" end>Find parking</NavLink>
          {user && <NavLink to="/bookings">My bookings</NavLink>}
          {hasRole('host') && <NavLink to="/host">Host</NavLink>}
          {hasRole('admin') && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="spacer" />
        {user ? (
          <>
            {!hasRole('host') && <button className="btn ghost" onClick={onBecomeHost}>Become a host</button>}
            <span className="muted">{user.name || user.phone}</span>
            <button className="btn ghost" onClick={async () => { await logout(); navigate('/login'); }}>Logout</button>
          </>
        ) : (
          <Link className="btn" to="/login">Login</Link>
        )}
      </header>
      <main className="container"><Outlet /></main>
    </>
  );
}
