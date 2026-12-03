import { useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { Bell, Bookmark, CreditCard, Download, History, LayoutDashboard, LogOut, Receipt, KeyRound, Printer } from 'lucide-react';
import { API_BASE, api, daysLeft, errMsg, fmtDate, money } from '../api.js';
import { Badge, Empty, Modal, Spinner, statusTone, useFetch, useToast } from '../components/ui.jsx';
import { BookCover } from '../components/BookCard.jsx';
import { useSession } from '../session.jsx';

const nav = [['', 'Overview', LayoutDashboard], ['history', 'Reading History', History], ['bookmarks', 'Bookmarks', Bookmark], ['downloads', 'My Downloads', Download],
  ['subscription', 'My Subscription', CreditCard], ['payments', 'Payment History', Receipt], ['notifications', 'Notifications', Bell]];

const Panel = ({ title, children, action }) => (
  <div><div className="mb-5 flex items-center justify-between"><h1 className="text-2xl font-bold">{title}</h1>{action}</div>{children}</div>
);
const Table = ({ head, children }) => (
  <div className="card overflow-x-auto"><table className="w-full min-w-[34rem]"><thead className="border-b border-navy-100 bg-navy-50/60"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead><tbody className="divide-y divide-navy-100/70">{children}</tbody></table></div>
);
const BookRow = ({ b }) => (
  <Link to={`/books/${b.id}`} className="flex items-center gap-3 hover:text-gold-700"><div className="w-9 shrink-0"><BookCover book={b} /></div><div className="min-w-0"><p className="truncate text-sm font-semibold">{b.title}</p><p className="truncate text-xs text-navy-600">{b.author}</p></div></Link>
);

function Overview() {
  const { data, loading } = useFetch(() => api.get('/library/overview'));
  const { me } = useSession();
  if (loading) return <Spinner />;
  const s = data.subscription;
  return (
    <Panel title={`Welcome, ${me?.name?.split(' ')[0] || 'reader'}`}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card bg-navy-900 p-5 text-white lg:col-span-2"><p className="text-xs uppercase tracking-widest text-gold-400">Subscription</p>
          {s ? <><p className="mt-1 font-serif text-2xl font-bold">{s.planName}</p><p className="text-sm text-navy-200">{daysLeft(s.expiryDate)} days left • expires {fmtDate(s.expiryDate)}</p></> :
            <><p className="mt-1 font-serif text-2xl font-bold">No active plan</p><Link to="/plans" className="btn-gold btn-sm mt-3">View plans</Link></>}</div>
        {[['Books read', data.counts.history, History], ['Bookmarks', data.counts.bookmarks, Bookmark]].map(([l, n, I]) => <div key={l} className="card p-5"><I className="h-5 w-5 text-gold-600" /><p className="mt-2 font-serif text-3xl font-bold">{n}</p><p className="text-sm text-navy-600">{l}</p></div>)}
      </div>
      <h2 className="mb-4 mt-10 text-xl font-bold">Continue reading</h2>
      {data.continueReading.length ? (
        <div className="grid gap-4 sm:grid-cols-2">{data.continueReading.map((h) => (
          <div key={h._id} className="card flex gap-4 p-4"><div className="w-20 shrink-0"><BookCover book={h.book} /></div>
            <div className="flex min-w-0 flex-1 flex-col"><p className="truncate font-serif font-semibold">{h.book.title}</p><p className="text-sm text-navy-600">{h.book.author}</p>
              <div className="mt-3 h-1.5 rounded bg-navy-100"><div className="h-full rounded bg-gold-500" style={{ width: `${h.progress}%` }} /></div><p className="mt-1 text-xs text-navy-600">{h.progress}% • last page {h.lastPage}</p>
              <Link to={`/read/${h.book.id}`} className="btn-gold btn-sm mt-auto w-fit">Continue</Link></div></div>
        ))}</div>
      ) : <Empty icon={History} title="Nothing in progress" text="Open any book and we will remember where you stopped."><Link to="/explore" className="btn-navy">Explore books</Link></Empty>}
    </Panel>
  );
}

function ReadingHistory() {
  const { data, loading } = useFetch(() => api.get('/library/history'));
  if (loading) return <Spinner />;
  return <Panel title="Reading History">{data.length ? <Table head={['Book', 'Progress', 'Last page', 'Last read', '']}>
    {data.map((h) => <tr key={h._id}><td className="td"><BookRow b={h.book} /></td><td className="td w-40"><div className="h-1.5 rounded bg-navy-100"><div className="h-full rounded bg-gold-500" style={{ width: `${h.progress}%` }} /></div><span className="text-xs text-navy-600">{h.progress}%</span></td><td className="td">{h.lastPage}</td><td className="td">{fmtDate(h.updatedAt)}</td><td className="td"><Link to={`/read/${h.book.id}`} className="btn-outline btn-sm">Continue</Link></td></tr>)}
  </Table> : <Empty icon={History} title="No reading history yet" />}</Panel>;
}

function Bookmarks() {
  const { data, loading, reload } = useFetch(() => api.get('/library/bookmarks'));
  if (loading) return <Spinner />;
  return <Panel title="My Bookmarks">{data.length ? <Table head={['Book', 'Bookmark', 'Saved', '']}>
    {data.map((b) => <tr key={b._id}><td className="td"><BookRow b={b.book} /></td><td className="td">{b.label || `Page ${b.page}`}</td><td className="td">{fmtDate(b.createdAt)}</td>
      <td className="td flex gap-2"><Link to={`/read/${b.book.id}`} className="btn-outline btn-sm">Open</Link><button className="btn-outline btn-sm" onClick={async () => { await api.delete(`/library/bookmarks/${b._id}`); reload(); }}>Remove</button></td></tr>)}
  </Table> : <Empty icon={Bookmark} title="No bookmarks yet" text="Tap the bookmark icon while reading to save your place." />}</Panel>;
}

function Downloads() {
  const { data, loading, reload } = useFetch(() => api.get('/library/downloads'));
  const toast = useToast();
  if (loading) return <Spinner />;
  const again = async (b) => {
    try { const { data: d } = await api.post('/library/downloads', { bookId: b.id }); const a = document.createElement('a'); a.href = API_BASE + d.url; a.click(); toast('Download authorised'); }
    catch (e) { toast(errMsg(e), 'error'); }
    reload();
  };
  return <Panel title="My Downloads">
    <p className="mb-4 text-sm text-navy-600">Your authorised download records. Each request is verified against your active subscription and plan limits.</p>
    {data.length ? <Table head={['Book', 'Category', 'Date', 'Status', '']}>
      {data.map((d) => <tr key={d._id}><td className="td"><BookRow b={d.book} /></td><td className="td">{d.book.category?.name}</td><td className="td">{fmtDate(d.createdAt, true)}</td>
        <td className="td"><Badge tone={statusTone(d.status)}>{d.status}</Badge>{d.reason && <p className="mt-1 max-w-[14rem] text-xs text-navy-600">{d.reason}</p>}</td>
        <td className="td">{d.status !== 'revoked' && <button className="btn-outline btn-sm" onClick={() => again(d.book)}>Download again</button>}</td></tr>)}
    </Table> : <Empty icon={Download} title="No downloads yet" text="Subscribers can download books from any book page."><Link to="/explore" className="btn-navy">Explore books</Link></Empty>}
  </Panel>;
}

function Subscription() {
  const { data, loading } = useFetch(() => api.get('/library/subscription'));
  if (loading) return <Spinner />;
  const a = data.active;
  return <Panel title="My Subscription" action={<Link to="/plans" className="btn-gold btn-sm">{a ? 'Renew / Upgrade' : 'View plans'}</Link>}>
    {a ? (
      <div className="card mb-8 grid gap-4 p-6 sm:grid-cols-4">
        {[['Plan', a.planName], ['Started', fmtDate(a.startDate)], ['Expires', `${fmtDate(a.expiryDate)} (${daysLeft(a.expiryDate)}d left)`], ['Downloads', a.downloadLimit ? `${a.downloadsUsed} / ${a.downloadLimit}` : `${a.downloadsUsed} (unlimited)`]].map(([k, v]) => <div key={k}><p className="label">{k}</p><p className="font-semibold">{v}</p></div>)}
      </div>
    ) : <div className="mb-8"><Empty icon={CreditCard} title="No active subscription" text="Subscribe to unlock premium books and downloads." /></div>}
    <h2 className="mb-3 text-lg font-bold">History</h2>
    {data.history.length ? <Table head={['Plan', 'Amount', 'Start', 'Expiry', 'Status']}>
      {data.history.map((s) => { const st = s.status === 'active' && new Date(s.expiryDate) < new Date() ? 'expired' : s.status; return <tr key={s._id}><td className="td font-semibold">{s.planName}</td><td className="td">{money(s.amount)}</td><td className="td">{fmtDate(s.startDate)}</td><td className="td">{fmtDate(s.expiryDate)}</td><td className="td"><Badge tone={statusTone(st)}>{st}</Badge></td></tr>; })}
    </Table> : <p className="text-sm text-navy-600">No subscriptions yet.</p>}
  </Panel>;
}

function Invoice({ id, onClose }) {
  const { data } = useFetch(() => api.get(`/library/payments/${id}/invoice`));
  return <Modal open onClose={onClose} title="Invoice">{!data ? <Spinner /> : (
    <div id="invoice" className="space-y-4 text-sm">
      <div className="flex justify-between"><div><p className="font-serif text-xl font-bold">Time2Cart E-Book Library</p><p className="text-navy-600">Tax invoice / receipt</p></div><div className="text-right"><p className="font-semibold">{data.payment.invoiceNo}</p><p className="text-navy-600">{fmtDate(data.payment.updatedAt)}</p></div></div>
      <div className="rounded-lg bg-navy-50 p-3"><p className="font-semibold">{data.customer.name}</p><p>{data.customer.email}</p><p>Member ID {data.customer.code}</p></div>
      <table className="w-full"><tbody className="divide-y divide-navy-100">
        <tr><td className="py-2">{data.payment.planName} subscription</td><td className="py-2 text-right">{money(data.payment.amount)}</td></tr>
        {data.subscription && <tr><td className="py-2 text-navy-600">Valid {fmtDate(data.subscription.startDate)} – {fmtDate(data.subscription.expiryDate)}</td><td /></tr>}
        <tr><td className="py-2 font-bold">Total paid</td><td className="py-2 text-right font-bold">{money(data.payment.amount)}</td></tr></tbody></table>
      <p className="text-xs text-navy-600">Payment ID {data.payment.paymentId} • Method {data.payment.method || '—'}</p>
      <button className="btn-navy" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</button>
    </div>)}</Modal>;
}

function Payments() {
  const { data, loading } = useFetch(() => api.get('/library/payments'));
  const [inv, setInv] = useState(null);
  if (loading) return <Spinner />;
  return <Panel title="Payment History">{data.length ? <Table head={['Date', 'Plan', 'Amount', 'Method', 'Status', 'Invoice']}>
    {data.map((p) => <tr key={p._id}><td className="td">{fmtDate(p.createdAt, true)}</td><td className="td font-semibold">{p.planName}</td><td className="td">{money(p.amount)}</td><td className="td uppercase">{p.method || '—'}</td><td className="td"><Badge tone={statusTone(p.status)}>{p.status === 'created' ? 'pending' : p.status}</Badge></td>
      <td className="td">{p.status === 'success' ? <button className="btn-outline btn-sm" onClick={() => setInv(p._id)}>{p.invoiceNo}</button> : '—'}</td></tr>)}
  </Table> : <Empty icon={Receipt} title="No payments yet" />}{inv && <Invoice id={inv} onClose={() => setInv(null)} />}</Panel>;
}

function Notifications() {
  const { data, loading, reload } = useFetch(() => api.get('/library/notifications'));
  const { refresh } = useSession();
  if (loading) return <Spinner />;
  const unread = data.some((n) => !n.read);
  return <Panel title="Notifications" action={unread && <button className="btn-outline btn-sm" onClick={async () => { await api.post('/library/notifications/read-all'); reload(); refresh(); }}>Mark all read</button>}>
    {data.length ? <div className="space-y-3">{data.map((n) => (
      <div key={n._id} className={`card flex items-start gap-3 p-4 ${n.read ? '' : 'border-gold-300 bg-gold-50/40'}`}>
        <Bell className={`mt-0.5 h-5 w-5 shrink-0 ${n.read ? 'text-navy-200' : 'text-gold-600'}`} />
        <div className="min-w-0 flex-1"><p className="font-semibold">{n.title}</p><p className="text-sm text-navy-600">{n.message}</p><p className="mt-1 text-xs text-navy-600/70">{fmtDate(n.createdAt, true)}</p></div>
        {n.link && <Link to={n.link} className="btn-outline btn-sm" onClick={() => api.post(`/library/notifications/${n._id}/read`).then(refresh)}>View</Link>}
      </div>))}</div> : <Empty icon={Bell} title="You are all caught up" />}
  </Panel>;
}

export default function Library() {
  const { me, ready, signOut } = useSession();
  const go = useNavigate();
  if (!ready) return <Spinner className="min-h-[50vh]" />;
  if (!me) return (
    <div className="container-x py-20"><Empty icon={KeyRound} title="Private library" text="My Library is available through the private access link issued to you by Time2Cart — after purchasing a plan or from the administrator. There is no login or registration.">
      <div className="flex gap-3"><Link to="/plans" className="btn-gold">View plans</Link><Link to="/contact" className="btn-outline">Lost your link?</Link></div></Empty></div>
  );
  return (
    <div className="container-x grid gap-8 py-8 lg:grid-cols-[15rem_1fr]">
      <aside className="lg:sticky lg:top-24 lg:h-fit">
        <div className="card mb-3 hidden p-4 lg:block"><p className="font-serif font-semibold">{me.name}</p><p className="truncate text-xs text-navy-600">{me.email}</p><p className="mt-1 text-xs text-gold-700">ID {me.code}</p></div>
        <nav className="scroll-thin flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {nav.map(([to, label, I]) => <NavLink key={to} to={`/library/${to}`} end={to === ''} className={({ isActive }) => `flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? 'bg-navy-900 text-white' : 'text-navy-800 hover:bg-white'}`}><I className="h-4 w-4" />{label}{label === 'Notifications' && me.unread > 0 && <span className="ml-auto rounded-full bg-gold-500 px-1.5 text-[10px] font-bold text-navy-950">{me.unread}</span>}</NavLink>)}
          <button onClick={() => { signOut(); go('/'); }} className="flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-navy-600 hover:bg-white"><LogOut className="h-4 w-4" /> Leave this device</button>
        </nav>
      </aside>
      <section className="min-w-0">
        <Routes>
          <Route index element={<Overview />} /><Route path="history" element={<ReadingHistory />} /><Route path="bookmarks" element={<Bookmarks />} />
          <Route path="downloads" element={<Downloads />} /><Route path="subscription" element={<Subscription />} /><Route path="payments" element={<Payments />} /><Route path="notifications" element={<Notifications />} />
        </Routes>
      </section>
    </div>
  );
}
