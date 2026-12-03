import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { adminApi, assetUrl, errMsg, money } from '../api.js';
import { Badge, Modal, Spinner, useFetch, useToast } from '../components/ui.jsx';
import { DataTable, Field, PageHead, Toggle } from './adminUi.jsx';

function CategoryForm({ cat, cats, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ name: cat?.name || '', description: cat?.description || '', parent: cat?.parent || '', active: cat?.active ?? true, order: cat?.order || 0 });
  const [img, setImg] = useState(null); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    const fd = new FormData(); Object.entries(f).forEach(([k, v]) => fd.append(k, v ?? '')); if (img) fd.append('image', img);
    try { await adminApi[cat ? 'put' : 'post'](`/admin/categories${cat ? '/' + cat._id : ''}`, fd); toast('Category saved'); onSaved(); }
    catch (er) { toast(errMsg(er), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={cat ? 'Edit category' : 'Add category'}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name *"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Description"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Parent category" hint="Leave empty for a top-level category, or choose one to create a subcategory"><select className="input" value={f.parent || ''} onChange={(e) => setF({ ...f, parent: e.target.value })}><option value="">None (top level)</option>{cats.filter((c) => !c.parent && c._id !== cat?._id).map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-4"><Field label="Display order"><input type="number" className="input" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value })} /></Field>
          <Field label="Image"><input type="file" accept="image/jpeg,image/png,image/webp" className="input" onChange={(e) => setImg(e.target.files[0] || null)} /></Field></div>
        <Toggle checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Active (visible on website)" />
        <div className="flex justify-end gap-3"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-gold" disabled={busy}>Save</button></div>
      </form>
    </Modal>
  );
}

export function Categories() {
  const toast = useToast();
  const { data, loading, reload } = useFetch(() => adminApi.get('/admin/categories'));
  const [form, setForm] = useState(null); const [del, setDel] = useState(null);
  const remove = async () => { try { await adminApi.delete(`/admin/categories/${del._id}`); toast('Category deleted'); setDel(null); reload(); } catch (e) { toast(errMsg(e), 'error'); setDel(null); } };
  if (loading) return <Spinner />;
  const name = (id) => data.find((c) => c._id === id)?.name;
  return (
    <>
      <PageHead title="Categories" subtitle="Changes appear on the public website immediately"><button className="btn-gold" onClick={() => setForm({})}><Plus className="h-4 w-4" /> Add category</button></PageHead>
      <DataTable head={['Category', 'Parent', 'Books', 'Order', 'Status', 'Actions']}>
        {data.map((c) => <tr key={c._id}><td className="td"><div className="flex items-center gap-3">{c.imageUrl ? <img src={assetUrl(c.imageUrl)} alt="" className="h-9 w-9 rounded-lg object-cover" /> : <span className="h-9 w-9 rounded-lg bg-navy-100" />}<div><p className="font-semibold">{c.name}</p><p className="text-xs text-navy-600">/{c.slug}</p></div></div></td>
          <td className="td">{c.parent ? name(c.parent) : '—'}</td><td className="td">{c.bookCount}</td><td className="td">{c.order}</td><td className="td"><Badge tone={c.active ? 'green' : 'grey'}>{c.active ? 'active' : 'inactive'}</Badge></td>
          <td className="td"><div className="flex gap-1"><button className="rounded-lg p-2 hover:bg-navy-50" onClick={() => setForm(c)}><Pencil className="h-4 w-4" /></button><button className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={() => setDel(c)}><Trash2 className="h-4 w-4" /></button></div></td></tr>)}
      </DataTable>
      {form && <CategoryForm cat={form._id ? form : null} cats={data} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete category?"><p className="text-sm">Delete “{del?.name}”? Categories that still contain books cannot be deleted.</p>
        <div className="mt-5 flex justify-end gap-3"><button className="btn-outline" onClick={() => setDel(null)}>Cancel</button><button className="btn-danger" onClick={remove}>Delete</button></div></Modal>
    </>
  );
}

const TYPES = { monthly: 30, quarterly: 90, halfyearly: 180, yearly: 365, custom: 30 };
function PlanForm({ plan, cats, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', type: 'custom', price: 0, durationDays: 30, downloadLimit: 0, allowedCategories: [], active: true, order: 0, ...plan, features: (plan?.features || []).join('\n') });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    const body = { ...f, features: f.features.split('\n').map((x) => x.trim()).filter(Boolean) };
    try { await adminApi[plan ? 'put' : 'post'](`/admin/plans${plan ? '/' + plan._id : ''}`, body); toast('Plan saved'); onSaved(); }
    catch (er) { toast(errMsg(er), 'error'); } finally { setBusy(false); }
  };
  const toggleCat = (id) => setF({ ...f, allowedCategories: f.allowedCategories.includes(id) ? f.allowedCategories.filter((x) => x !== id) : [...f.allowedCategories, id] });
  return (
    <Modal open onClose={onClose} wide title={plan ? 'Edit plan' : 'Create plan'}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Plan name *"><input className="input" required value={f.name} onChange={set('name')} /></Field>
        <Field label="Type"><select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value, durationDays: TYPES[e.target.value] })}>{Object.keys(TYPES).map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
        <Field label="Price (₹)"><input type="number" min="0" className="input" value={f.price} onChange={set('price')} /></Field>
        <Field label="Duration (days)"><input type="number" min="1" className="input" value={f.durationDays} onChange={set('durationDays')} /></Field>
        <Field label="Download limit" hint="0 = unlimited"><input type="number" min="0" className="input" value={f.downloadLimit} onChange={set('downloadLimit')} /></Field>
        <Field label="Display order"><input type="number" className="input" value={f.order} onChange={set('order')} /></Field>
        <div className="sm:col-span-2"><Field label="Features" hint="One per line"><textarea className="input min-h-[5rem]" value={f.features} onChange={set('features')} /></Field></div>
        <div className="sm:col-span-2"><label className="label">Allowed categories <span className="normal-case text-navy-600">(none selected = all)</span></label>
          <div className="flex max-h-36 flex-wrap gap-2 overflow-y-auto">{cats.map((c) => <button type="button" key={c._id} onClick={() => toggleCat(c._id)} className={`rounded-full border px-3 py-1 text-xs ${f.allowedCategories.includes(c._id) ? 'border-gold-500 bg-gold-100 font-semibold' : 'border-navy-100 bg-white'}`}>{c.name}</button>)}</div></div>
        <Toggle checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="Active" />
        <div className="flex justify-end gap-3 sm:col-span-2"><button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-gold" disabled={busy}>Save plan</button></div>
      </form>
    </Modal>
  );
}

export function Plans() {
  const toast = useToast();
  const { data, loading, reload } = useFetch(() => adminApi.get('/admin/plans'));
  const cats = useFetch(() => adminApi.get('/admin/categories'));
  const [form, setForm] = useState(null); const [del, setDel] = useState(null);
  const remove = async () => { try { const { data: r } = await adminApi.delete(`/admin/plans/${del._id}`); toast(r.deactivated ? 'Plan has subscribers, so it was deactivated instead' : 'Plan deleted'); setDel(null); reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  if (loading) return <Spinner />;
  return (
    <>
      <PageHead title="Subscription plans"><button className="btn-gold" onClick={() => setForm({})}><Plus className="h-4 w-4" /> Create plan</button></PageHead>
      <DataTable head={['Plan', 'Price', 'Duration', 'Downloads', 'Categories', 'Status', 'Actions']}>
        {data.map((p) => <tr key={p._id}><td className="td"><p className="font-semibold">{p.name}</p><p className="text-xs capitalize text-navy-600">{p.type}</p></td><td className="td">{money(p.price)}</td><td className="td">{p.durationDays} days</td><td className="td">{p.downloadLimit || 'Unlimited'}</td>
          <td className="td">{p.allowedCategories.length ? `${p.allowedCategories.length} selected` : 'All'}</td><td className="td"><Badge tone={p.active ? 'green' : 'grey'}>{p.active ? 'active' : 'inactive'}</Badge></td>
          <td className="td"><div className="flex gap-1"><button className="rounded-lg p-2 hover:bg-navy-50" onClick={() => setForm(p)}><Pencil className="h-4 w-4" /></button><button className="rounded-lg p-2 text-red-600 hover:bg-red-50" onClick={() => setDel(p)}><Trash2 className="h-4 w-4" /></button></div></td></tr>)}
      </DataTable>
      {form && cats.data && <PlanForm plan={form._id ? form : null} cats={cats.data} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete plan?"><p className="text-sm">Delete “{del?.name}”? Plans that already have subscribers are deactivated instead.</p>
        <div className="mt-5 flex justify-end gap-3"><button className="btn-outline" onClick={() => setDel(null)}>Cancel</button><button className="btn-danger" onClick={remove}>Delete</button></div></Modal>
    </>
  );
}
