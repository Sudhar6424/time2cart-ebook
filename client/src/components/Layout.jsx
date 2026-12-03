import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BookOpen, Menu, X, Search, Library, Mail, Phone, MapPin } from 'lucide-react';
import { useSession } from '../session.jsx';

export const Logo = ({ light }) => (
  <Link to="/" className="flex items-center gap-2.5" aria-label="Time2Cart E-Book Library">
    <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-gold-400 shadow-sm"><BookOpen className="h-5 w-5" /></span>
    <span className="leading-tight">
      <span className={`block font-serif text-lg font-bold tracking-tight ${light ? 'text-white' : 'text-navy-900'}`}>Time<span className="text-gold-500">2</span>Cart</span>
      <span className={`block text-[10px] font-semibold uppercase tracking-[.22em] ${light ? 'text-navy-200' : 'text-navy-600'}`}>E-Book Library</span>
    </span>
  </Link>
);

const links = [['/', 'Home'], ['/explore', 'Explore Books'], ['/categories', 'Categories'], ['/plans', 'Subscription Plans'], ['/about', 'About Us'], ['/contact', 'Contact Us']];

function Header() {
  const [open, setOpen] = useState(false);
  const { me } = useSession();
  const nav = useNavigate();
  const cls = ({ isActive }) => `rounded-md px-3 py-2 text-sm font-medium transition ${isActive ? 'text-gold-700' : 'text-navy-800 hover:text-gold-600'}`;
  return (
    <header className="sticky top-0 z-50 border-b border-navy-100/70 bg-white/90 backdrop-blur">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Logo />
        <nav className="hidden items-center gap-1 lg:flex">
          {links.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={cls}>{label}</NavLink>)}
        </nav>
        <div className="flex items-center gap-2">
          <button className="rounded-full p-2 text-navy-800 hover:bg-navy-50" onClick={() => nav('/explore?focus=1')} aria-label="Search"><Search className="h-5 w-5" /></button>
          {me && <Link to="/library" className="btn-navy btn-sm hidden sm:inline-flex"><Library className="h-4 w-4" /> My Library</Link>}
          <button className="rounded-md p-2 lg:hidden" onClick={() => setOpen(!open)} aria-label="Menu">{open ? <X /> : <Menu />}</button>
        </div>
      </div>
      {open && (
        <nav className="animate-fadeUp border-t border-navy-100 bg-white px-4 pb-4 lg:hidden">
          {links.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)} className={(s) => cls(s) + ' block py-3'}>{label}</NavLink>)}
          {me && <Link to="/library" onClick={() => setOpen(false)} className="btn-navy mt-2 w-full"><Library className="h-4 w-4" /> My Library</Link>}
        </nav>
      )}
    </header>
  );
}

function Footer() {
  return (
    <footer className="mt-20 bg-navy-950 text-navy-200">
      <div className="container-x grid gap-10 py-14 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo light />
          <p className="mt-4 max-w-sm text-sm leading-relaxed">Read More. Discover More. Learn Everywhere. Spiritual wisdom, timeless literature and educational resources — securely readable online.</p>
        </div>
        <div>
          <h4 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wider text-gold-400">Explore</h4>
          <ul className="space-y-2 text-sm">
            {links.slice(1).map(([to, l]) => <li key={to}><Link className="hover:text-gold-300" to={to}>{l}</Link></li>)}
          </ul>
        </div>
        <div>
          <h4 className="mb-3 font-sans text-sm font-semibold uppercase tracking-wider text-gold-400">Contact</h4>
          <ul className="space-y-2 text-sm">
            <li className="flex gap-2"><Mail className="h-4 w-4 shrink-0 text-gold-400" /> support@time2cart.com</li>
            <li className="flex gap-2"><Phone className="h-4 w-4 shrink-0 text-gold-400" /> +91 00000 00000</li>
            <li className="flex gap-2"><MapPin className="h-4 w-4 shrink-0 text-gold-400" /> India</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs">© {new Date().getFullYear()} Time2Cart E-Book Library. All rights reserved. Content is protected and for personal reading only.</div>
    </footer>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main key={pathname} className="flex-1 animate-fadeUp"><Outlet /></main>
      <Footer />
    </div>
  );
}
