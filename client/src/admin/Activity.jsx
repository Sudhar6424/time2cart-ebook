import { useEffect, useState } from 'react';
import { adminApi, errMsg, fmtDate, money } from '../api.js';
import { Badge, Pagination, Spinner, statusTone, useFetch, useToast } from '../components/ui.jsx';
import { DataTable, Field, PageHead, SearchBox, useDebounced } from './adminUi.jsx';

export function Downloads() {
  const toast = useToast();
  const [q, setQ] = useState(''); const dq = useDebounced(q); const [status, setStatus] = useState(''); const [verification, setVerification] = useState(''); const [page, setPage] = useState(1);
  const { data, loading, reload } = useFetch(() => adminApi.get('/admin/downloads', { params: { q: dq, status, verification, page } }), [dq, status, verification, page]);
  useEffect(() => setPage(1), [dq, status, verification]);
  const revoke = async (d) => { try { await adminApi.post(`/admin/downloads/${d._id}/revoke`, {}); toast('Access revoked'); reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  return (
    <>
      <PageHead title="Download management" subtitle="Monitor every download request and revoke access">
        <SearchBox value={q} onChange={setQ} placeholder="User or book" />
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All download status</option>{['authorized', 'completed', 'revoked', 'denied'].map((s) => <option key={s}>{s}</option>)}</select>
        <select className="input !w-auto" value={verification} onChange={(e) => setVerification(e.target.value)}><option value="">All verification</option><option>verified</option><option>failed</option></select>
      </PageHead>
      {loading ? <Spinner /> : <>
        <DataTable head={['Requested', 'User', 'Book', 'Category', 'Plan', 'Verification', 'Download status', 'Action']} empty={!data.items.length && 'No download activity yet'}>
          {data.items.map((d) => <tr key={d._id}><td className="td whitespace-nowrap">{fmtDate(d.createdAt, true)}</td><td className="td">{d.user?.name}<p className="text-xs text-navy-600">{d.user?.email}</p></td>
            <td className="td">{d.book?.title || '(deleted)'}</td><td className="td">{d.book?.category?.name || '—'}</td><td className="td">{d.planName || '—'}</td>
            <td className="td"><Badge tone={statusTone(d.verification)}>{d.verification}</Badge></td><td className="td"><Badge tone={statusTone(d.status)}>{d.status}</Badge>{d.reason && <p className="mt-1 max-w-[14rem] text-xs text-navy-600">{d.reason}</p>}</td>
            <td className="td">{['authorized', 'completed'].includes(d.status) && <button className="btn-danger btn-sm" onClick={() => revoke(d)}>Revoke</button>}</td></tr>)}
        </DataTable><Pagination page={data.page} pages={data.pages} onChange={setPage} /></>}
    </>
  );
}

export function Payments() {
  const [status, setStatus] = useState(''); const [page, setPage] = useState(1);
  const { data, loading } = useFetch(() => adminApi.get('/admin/payments', { params: { status, page } }), [status, page]);
  return (
    <>
      <PageHead title="Payments"><select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}><option value="">All payments</option><option value="success">Successful</option><option value="failed">Failed</option><option value="created">Pending</option></select></PageHead>
      {loading ? <Spinner /> : <>
        <DataTable head={['Date', 'User', 'Plan', 'Amount', 'Method', 'Order / Payment ID', 'Invoice', 'Status']} empty={!data.items.length && 'No payments'}>
          {data.items.map((p) => <tr key={p._id}><td className="td whitespace-nowrap">{fmtDate(p.createdAt, true)}</td><td className="td">{p.user?.name}<p className="text-xs text-navy-600">{p.user?.email}</p></td><td className="td">{p.planName}</td><td className="td font-semibold">{money(p.amount)}</td>
            <td className="td uppercase">{p.method || '—'}</td><td className="td font-mono text-xs">{p.orderId}<br />{p.paymentId}</td><td className="td">{p.invoiceNo || '—'}</td>
            <td className="td"><Badge tone={statusTone(p.status)}>{p.status === 'created' ? 'pending' : p.status}</Badge>{p.mock && <Badge tone="gold">mock</Badge>}{p.failureReason && <p className="max-w-[12rem] text-xs text-navy-600">{p.failureReason}</p>}</td></tr>)}
        </DataTable><Pagination page={data.page} pages={data.pages} onChange={setPage} /></>}
    </>
  );
}

export function Announcements() {
  const toast = useToast();
  const [f, setF] = useState({ title: '', message: '' });
  const list = useFetch(() => adminApi.get('/admin/notifications'));
  const msgs = useFetch(() => adminApi.get('/admin/messages'));
  const send = async (e) => { e.preventDefault(); try { await adminApi.post('/admin/notifications', f); toast('Announcement sent to all members'); setF({ title: '', message: '' }); list.reload(); } catch (er) { toast(errMsg(er), 'error'); } };
  const mark = async (m) => { await adminApi.patch(`/admin/messages/${m._id}`, { handled: !m.handled }); msgs.reload(); };
  return (
    <>
      <PageHead title="Announcements & messages" subtitle="New book alerts are sent automatically when a book is published" />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <form onSubmit={send} className="card space-y-3 p-5"><h3 className="font-sans font-semibold">New announcement</h3>
            <Field label="Title"><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
            <Field label="Message"><textarea className="input" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} /></Field><button className="btn-gold">Send to all members</button></form>
          <div className="card divide-y divide-navy-100/70">{list.data?.map((n) => <div key={n._id} className="p-4"><div className="flex items-center justify-between"><p className="font-semibold">{n.title}</p><Badge tone={n.type === 'new_book' ? 'gold' : 'navy'}>{n.type.replace('_', ' ')}</Badge></div><p className="text-sm text-navy-600">{n.message}</p><p className="text-xs text-navy-600/70">{fmtDate(n.createdAt, true)}</p></div>)}
            {list.data && !list.data.length && <p className="p-6 text-center text-sm text-navy-600">No broadcasts yet</p>}</div>
        </div>
        <div><h3 className="mb-3 font-sans font-semibold">Contact messages</h3>
          <div className="card divide-y divide-navy-100/70">{msgs.data?.map((m) => <div key={m._id} className="p-4"><div className="flex items-start justify-between gap-2"><div><p className="font-semibold">{m.subject || '(no subject)'}</p><p className="text-xs text-navy-600">{m.name} • {m.email} • {fmtDate(m.createdAt, true)}</p></div>
            <button className="btn-outline btn-sm" onClick={() => mark(m)}>{m.handled ? 'Reopen' : 'Mark handled'}</button></div><p className={`mt-2 whitespace-pre-line text-sm ${m.handled ? 'text-navy-600/60' : ''}`}>{m.message}</p></div>)}
            {msgs.data && !msgs.data.length && <p className="p-6 text-center text-sm text-navy-600">No messages</p>}</div></div>
      </div>
    </>
  );
}

export function Logs() {
  const [page, setPage] = useState(1);
  const { data, loading } = useFetch(() => adminApi.get('/admin/logs', { params: { page } }), [page]);
  return (
    <>
      <PageHead title="Admin activity logs" subtitle="Audit trail of important admin actions" />
      {loading ? <Spinner /> : <>
        <DataTable head={['Time', 'Admin', 'Action', 'Target', 'IP']} empty={!data.items.length && 'No activity'}>
          {data.items.map((l) => <tr key={l._id}><td className="td whitespace-nowrap">{fmtDate(l.createdAt, true)}</td><td className="td">{l.adminEmail}</td><td className="td font-mono text-xs">{l.action}</td><td className="td">{l.target || '—'}</td><td className="td text-xs">{l.ip}</td></tr>)}
        </DataTable><Pagination page={data.page} pages={data.pages} onChange={setPage} /></>}
    </>
  );
}
