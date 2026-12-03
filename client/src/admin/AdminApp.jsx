import { useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { BookOpen, Download, FolderTree, LayoutDashboard, LogOut, Menu, Megaphone, ScrollText, Tags, Users, WalletCards, X, CreditCard, Eye } from 'lucide-react';
import { adminApi, errMsg } from '../api.js';
import { useToast } from '../components/ui.jsx';
import Dashboard from './Dashboard.jsx';
import Books from './Books.jsx';
import { Categories, Plans } from './Catalog.jsx';
import SubscriptionUsers from './SubscriptionUsers.jsx';
import { Downloads, Payments, Announcements, Logs } from './Activity.jsx';

function Login() {
  const nav = useNavigate();
  const toast = useToast();
  const [f, setF] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { document.title = 'Admin • Time2Cart'; }, []);
  if (localStorage.getItem('t2c_admin_token')) return <Navigate to="/admin" replace />;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const { data } = await adminApi.post('/admin/auth/login', f); localStorage.setItem('t2c_admin_token', data.token); localStorage.setItem('t2c_admin_name', data.admin.name); nav('/admin', { replace: true }); }
    catch (er) { toast(errMsg(er), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-navy-950 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-lift">
        <div className="text-center"><span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-gold-400"><BookOpen /></span>
          <h1 className="mt-3 text-2xl font-bold">Admin Panel</h1><p className="text-sm text-navy-600">Time2Cart E-Book Library</p></div>
        <div><label className="label">Email</label><input className="input" type="email" required autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><label className="label">Password</label><input className="input" type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        <button className="btn-gold w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}

const items = [['', 'Dashboard', LayoutDashboard], ['books', 'Books', BookOpen], ['categories', 'Categories', FolderTree], ['plans', 'Plans', Tags], ['users', 'Subscription Users', Users],
  ['downloads', 'Downloads', Download], ['payments', 'Payments', CreditCard], ['announcements', 'Announcements & Messages', Megaphone], ['logs', 'Activity Logs', ScrollText]];

function Shell() {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  useEffect(() => { document.title = 'Admin • Time2Cart'; }, []);
  if (!localStorage.getItem('t2c_admin_token')) return <Navigate to="/admin/login" replace />;
  const side = (
    <nav className="flex h-full flex-col bg-navy-950 p-4 text-navy-200">
      <Link to="/admin" className="mb-6 flex items-center gap-2 px-2 font-serif text-lg font-bold text-white"><WalletCards className="h-6 w-6 text-gold-400" /> Time<span className="text-gold-400">2</span>Cart <span className="rounded bg-gold-500 px-1.5 text-[10px] font-sans font-bold text-navy-950">ADMIN</span></Link>
      <div className="flex-1 space-y-1 overflow-y-auto">
        {items.map(([to, l, I]) => <NavLink key={to} to={`/admin/${to}`} end={to === ''} onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${isActive ? 'bg-gold-500 text-navy-950' : 'hover:bg-white/10 hover:text-white'}`}><I className="h-4 w-4" />{l}</NavLink>)}
        <a href="/" target="_blank" rel="noreferrer" className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-white/10 hover:text-white"><Eye className="h-4 w-4" />View website</a>
      </div>
      <button onClick={() => { localStorage.removeItem('t2c_admin_token'); nav('/admin/login'); }} className="mt-3 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm hover:bg-white/10 hover:text-white"><LogOut className="h-4 w-4" /> Sign out</button>
    </nav>
  );
  return (
    <div className="min-h-screen bg-paper lg:grid lg:grid-cols-[16.5rem_1fr]">
      <aside className="sticky top-0 hidden h-screen lg:block">{side}</aside>
      {open && <div className="fixed inset-0 z-50 flex lg:hidden"><div className="w-72 max-w-[85%]">{side}</div><div className="flex-1 bg-black/50" onClick={() => setOpen(false)} /></div>}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-navy-100 bg-white/90 px-4 py-3 backdrop-blur lg:px-8">
          <button className="lg:hidden" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
          <p className="text-sm text-navy-600">Signed in as <b className="text-navy-900">{localStorage.getItem('t2c_admin_name') || 'Admin'}</b></p>
        </header>
        <main className="p-4 lg:p-8">
          <Routes>
            <Route index element={<Dashboard />} /><Route path="books" element={<Books />} /><Route path="categories" element={<Categories />} /><Route path="plans" element={<Plans />} />
            <Route path="users" element={<SubscriptionUsers />} /><Route path="downloads" element={<Downloads />} /><Route path="payments" element={<Payments />} />
            <Route path="announcements" element={<Announcements />} /><Route path="logs" element={<Logs />} /><Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

export default function AdminApp() {
  return <Routes><Route path="login" element={<Login />} /><Route path="*" element={<Shell />} /></Routes>;
}
