import { useEffect, useState } from 'react';
import { Copy, Eye, Plus } from 'lucide-react';
import { adminApi, errMsg, fmtDate, money } from '../api.js';
import { Badge, Modal, Pagination, Spinner, statusTone, useFetch, useToast } from '../components/ui.jsx';
import { DataTable, Field, PageHead, SearchBox, useDebounced } from './adminUi.jsx';

const FILTERS = [['', 'All Users'], ['active', 'Active Subscribers'], ['expired', 'Expired Subscribers'], ['free', 'Free Users'], ['monthly', 'Monthly Subscribers'], ['quarterly', 'Quarterly Subscribers'], ['yearly', 'Yearly Subscribers'], ['success', 'Successful Payments'], ['failed', 'Failed Payments']];

function LinkBox({ link }) {
  const toast = useToast();
  return <div className="rounded-xl border border-gold-300 bg-gold-50 p-4 text-sm"><p className="font-semibold">Private access link (shown once)</p>
    <p className="mt-1 text-xs text-navy-600">Share this link with the user through a secure channel. Generating a new link invalidates the old one.</p>
    <div className="mt-2 flex gap-2"><input readOnly className="input !py-1.5 text-xs" value={link} onFocus={(e) => e.target.select()} /><button className="btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(link); toast('Copied'); }}><Copy className="h-4 w-4" /></button></div></div>;
}

function AddUser({ onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', email: '', phone: '' }); const [link, setLink] = useState('');
  const submit = async (e) => { e.preventDefault(); try { const { data } = await adminApi.post('/admin/users', f); setLink(data.accessLink); onDone(); } catch (er) { toast(errMsg(er), 'error'); } };
  return <Modal open onClose={onClose} title="Create user & access link">
    {link ? <LinkBox link={link} /> : <form onSubmit={submit} className="space-y-4">
      <Field label="Name *"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <Field label="Email *"><input type="email" className="input" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
      <Field label="Phone"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
      <div className="flex justify-end"><button className="btn-gold">Create user</button></div></form>}
  </Modal>;
}

function Detail({ id, onClose, onChanged }) {
  const toast = useToast();
  const { data, loading, reload } = useFetch(() => adminApi.get(`/admin/users/${id}`), [id]);
  const plans = useFetch(() => adminApi.get('/admin/plans'));
  const [tab, setTab] = useState('subscription'); const [link, setLink] = useState(''); const [days, setDays] = useState(30); const [planId, setPlanId] = useState('');
  const act = async (fn, msg) => { try { await fn(); toast(msg); reload(); onChanged(); } catch (e) { toast(errMsg(e), 'error'); } };
  const u = data?.user;
  const cur = data?.subscriptions?.[0];
  return (
    <Modal open onClose={onClose} wide title="User details">
      {loading || !u ? <Spinner /> : (
        <div className="space-y-5">
          <div className="grid gap-3 rounded-xl bg-navy-50 p-4 text-sm sm:grid-cols-3">
            <div><p className="label">User</p><p className="font-semibold">{u.name} <span className="text-xs text-gold-700">{u.code}</span></p><p>{u.email}</p><p>{u.phone || '—'}</p></div>
            <div><p className="label">Status</p><Badge tone={statusTone(u.status)}>{u.status}</Badge> {u.blocked && <Badge tone="red">blocked</Badge>}<p className="mt-1">Joined {fmtDate(u.createdAt)}</p><p>Books read: {data.readingCount}</p></div>
            <div className="flex flex-wrap content-start gap-2">
              <button className={u.blocked ? 'btn-navy btn-sm' : 'btn-danger btn-sm'} onClick={() => act(() => adminApi.patch(`/admin/users/${id}/block`, { blocked: !u.blocked }), u.blocked ? 'User unblocked' : 'User blocked')}>{u.blocked ? 'Unblock user' : 'Block user'}</button>
              <button className="btn-outline btn-sm" onClick={async () => { try { setLink((await adminApi.post(`/admin/users/${id}/access-link`)).data.accessLink); } catch (e) { toast(errMsg(e), 'error'); } }}>New access link</button></div>
          </div>
          {link && <LinkBox link={link} />}
          <div className="flex gap-1 border-b border-navy-100">{['subscription', 'payments', 'downloads'].map((t) => <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 text-sm font-semibold capitalize ${tab === t ? 'border-b-2 border-gold-500 text-navy-900' : 'text-navy-600'}`}>{t === 'subscription' ? 'Subscriptions' : t === 'payments' ? 'Payment history' : 'Download history'}</button>)}</div>
          {tab === 'subscription' && <>
            <div className="flex flex-wrap items-end gap-3 rounded-xl border border-navy-100 p-4">
              <Field label="Assign plan"><select className="input !w-48" value={planId} onChange={(e) => setPlanId(e.target.value)}><option value="">Select plan</option>{plans.data?.filter((p) => p.active).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}</select></Field>
              <button className="btn-gold btn-sm" disabled={!planId} onClick={() => act(() => adminApi.post(`/admin/users/${id}/subscription`, { planId }), 'Subscription activated')}>Activate</button>
              {cur && <><Field label="Extend by (days)"><input type="number" min="1" className="input !w-24" value={days} onChange={(e) => setDays(e.target.value)} /></Field>
                <button className="btn-outline btn-sm" onClick={() => act(() => adminApi.post(`/admin/subscriptions/${cur._id}/extend`, { days }), 'Subscription extended')}>Extend latest</button>
                {cur.status === 'active' ? <button className="btn-danger btn-sm" onClick={() => act(() => adminApi.post(`/admin/subscriptions/${cur._id}/deactivate`), 'Deactivated')}>Deactivate</button>
                  : <button className="btn-navy btn-sm" onClick={() => act(() => adminApi.post(`/admin/subscriptions/${cur._id}/activate`), 'Activated')}>Reactivate</button>}</>}
            </div>
            <DataTable head={['Plan', 'Amount', 'Start', 'Expiry', 'Downloads', 'Status']} empty={!data.subscriptions.length && 'No subscriptions'}>
              {data.subscriptions.map((s) => { const st = s.status === 'active' && new Date(s.expiryDate) < new Date() ? 'expired' : s.status; return <tr key={s._id}><td className="td">{s.planName}<p className="text-xs text-navy-600">{s.source}</p></td><td className="td">{money(s.amount)}</td><td className="td">{fmtDate(s.startDate)}</td><td className="td">{fmtDate(s.expiryDate)}</td><td className="td">{s.downloadsUsed}{s.downloadLimit ? ` / ${s.downloadLimit}` : ''}</td><td className="td"><Badge tone={statusTone(st)}>{st}</Badge></td></tr>; })}
            </DataTable></>}
          {tab === 'payments' && <DataTable head={['Date', 'Plan', 'Amount', 'Method', 'Invoice', 'Status']} empty={!data.payments.length && 'No payments'}>
            {data.payments.map((p) => <tr key={p._id}><td className="td">{fmtDate(p.createdAt, true)}</td><td className="td">{p.planName}</td><td className="td">{money(p.amount)}</td><td className="td uppercase">{p.method || '—'}</td><td className="td">{p.invoiceNo || '—'}</td><td className="td"><Badge tone={statusTone(p.status)}>{p.status}</Badge>{p.failureReason && <p className="text-xs text-navy-600">{p.failureReason}</p>}</td></tr>)}</DataTable>}
          {tab === 'downloads' && <DataTable head={['Date', 'Book', 'Plan', 'Verification', 'Status']} empty={!data.downloads.length && 'No downloads'}>
            {data.downloads.map((d) => <tr key={d._id}><td className="td">{fmtDate(d.createdAt, true)}</td><td className="td">{d.book?.title || '(deleted)'}</td><td className="td">{d.planName || '—'}</td><td className="td"><Badge tone={statusTone(d.verification)}>{d.verification}</Badge></td><td className="td"><Badge tone={statusTone(d.status)}>{d.status}</Badge></td></tr>)}</DataTable>}
        </div>
      )}
    </Modal>
  );
}

export default function SubscriptionUsers() {
  const [filter, setFilter] = useState(''); const [q, setQ] = useState(''); const dq = useDebounced(q); const [page, setPage] = useState(1);
  const [detail, setDetail] = useState(null); const [add, setAdd] = useState(false);
  const { data, loading, reload } = useFetch(() => adminApi.get('/admin/users', { params: { filter, q: dq, page } }), [filter, dq, page]);
  useEffect(() => setPage(1), [filter, dq]);
  return (
    <>
      <PageHead title="Subscription Users" subtitle={data ? `${data.total} users` : ''}>
        <SearchBox value={q} onChange={setQ} placeholder="Name, email or phone" />
        <select className="input !w-auto" value={filter} onChange={(e) => setFilter(e.target.value)}>{FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <button className="btn-gold" onClick={() => setAdd(true)}><Plus className="h-4 w-4" /> Add user</button>
      </PageHead>
      {loading ? <Spinner /> : <>
        <DataTable head={['User ID', 'Name', 'Email', 'Phone', 'Plan', 'Amount', 'Start', 'Expiry', 'Status', 'Downloads', 'Actions']} empty={!data.items.length && 'No users match this filter'}>
          {data.items.map((u) => <tr key={u.id} className={u.blocked ? 'bg-red-50/40' : ''}>
            <td className="td font-mono text-xs">{u.code}</td><td className="td font-semibold">{u.name}{u.blocked && <Badge tone="red">blocked</Badge>}</td><td className="td">{u.email}</td><td className="td">{u.phone || '—'}</td>
            <td className="td">{u.plan}</td><td className="td">{u.amount ? money(u.amount) : '—'}</td><td className="td whitespace-nowrap">{fmtDate(u.startDate)}</td><td className="td whitespace-nowrap">{fmtDate(u.expiryDate)}</td>
            <td className="td"><Badge tone={statusTone(u.status)}>{u.status}</Badge></td><td className="td">{u.downloadCount}</td>
            <td className="td"><button className="btn-outline btn-sm" onClick={() => setDetail(u.id)}><Eye className="h-4 w-4" /> Manage</button></td></tr>)}
        </DataTable>
        <Pagination page={data.page} pages={data.pages} onChange={setPage} /></>}
      {detail && <Detail id={detail} onClose={() => setDetail(null)} onChanged={reload} />}
      {add && <AddUser onClose={() => setAdd(false)} onDone={reload} />}
    </>
  );
}
