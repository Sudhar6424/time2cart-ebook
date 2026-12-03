import { useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Mail, ShieldCheck, Users } from 'lucide-react';
import { api, errMsg } from '../api.js';
import { SectionTitle, useToast } from '../components/ui.jsx';

export function About() {
  return (
    <div className="container-x py-14">
      <SectionTitle eyebrow="About Us" title="A premium home for readers" />
      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <div className="space-y-4 leading-relaxed text-navy-800">
          <p>Time2Cart E-Book Library brings devotional songs, the great epics, spiritual and religious texts, Tamil and English literature, educational resources and more together in one beautifully simple digital library.</p>
          <p>Our mission is simple: <b>Read More. Discover More. Learn Everywhere.</b> Explore the catalogue freely, read online on any device, and subscribe for premium titles and secure downloads.</p>
          <p>Every book is stored in private cloud storage and delivered through authenticated, short-lived streams so authors and publishers can trust the platform with their work.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
          {[[BookOpen, 'Curated library', 'Spiritual, literary and educational titles'], [ShieldCheck, 'Protected content', 'Private storage and secure streaming'], [Users, 'For every reader', 'Free books plus premium subscriptions']].map(([I, t, x]) => (
            <div key={t} className="card p-5"><I className="h-7 w-7 text-gold-600" /><h3 className="mt-3 font-sans font-semibold">{t}</h3><p className="mt-1 text-sm text-navy-600">{x}</p></div>
          ))}
        </div>
      </div>
      <div className="mt-10"><Link to="/explore" className="btn-gold">Start exploring</Link></div>
    </div>
  );
}

export function Contact() {
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', subject: '', message: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const send = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post('/contact', f); toast('Thank you! We will get back to you soon.'); setF({ name: '', email: '', subject: '', message: '' }); }
    catch (er) { toast(errMsg(er), 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="container-x py-14">
      <SectionTitle eyebrow="Contact Us" title="We would love to hear from you" subtitle="Questions about plans, access or content? Send us a message." />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_20rem]">
        <form onSubmit={send} className="card space-y-4 p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div><label className="label">Name</label><input className="input" required value={f.name} onChange={set('name')} /></div>
            <div><label className="label">Email</label><input type="email" className="input" required value={f.email} onChange={set('email')} /></div>
          </div>
          <div><label className="label">Subject</label><input className="input" value={f.subject} onChange={set('subject')} /></div>
          <div><label className="label">Message</label><textarea className="input min-h-[8rem]" required minLength={5} value={f.message} onChange={set('message')} /></div>
          <button className="btn-gold" disabled={busy}>{busy ? 'Sending…' : 'Send message'}</button>
        </form>
        <div className="card h-fit space-y-3 p-6 text-sm"><Mail className="h-6 w-6 text-gold-600" /><p className="font-semibold">Email</p><p className="text-navy-600">support@time2cart.com</p><p className="pt-2 text-navy-600">Lost your access link? Write to us from your registered email and we will issue a new one.</p></div>
      </div>
    </div>
  );
}

export const NotFound = () => (
  <div className="container-x py-24 text-center"><p className="font-serif text-6xl font-bold text-gold-500">404</p><h1 className="mt-2 text-2xl font-bold">Page not found</h1>
    <Link to="/" className="btn-navy mt-6">Back to home</Link></div>
);
