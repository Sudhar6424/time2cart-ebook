import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Pencil, Plus, Star, Trash2, Upload } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { adminApi, errMsg, fmtDate } from '../api.js';
import { Badge, Modal, Pagination, Spinner, useFetch, useToast } from '../components/ui.jsx';
import { BookCover } from '../components/BookCard.jsx';
import { DataTable, Field, PageHead, SearchBox, Toggle, useDebounced } from './adminUi.jsx';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;
const LANGS = ['English', 'Tamil', 'Sanskrit', 'Hindi', 'Telugu', 'Malayalam', 'Kannada', 'Other'];
const blank = { title: '', author: '', description: '', category: '', language: 'English', publisher: '', publishedDate: '', isbn: '', tags: '', access: 'free', featured: false, published: true };

function BookForm({ book, cats, onClose, onSaved }) {
  const toast = useToast();
  const edit = !!book;
  const [f, setF] = useState(edit ? { ...blank, ...book, category: book.categoryId, tags: (book.tags || []).join(', '), publishedDate: book.publishedDate?.slice(0, 10) || '' } : blank);
  const [file, setFile] = useState(null); const [cover, setCover] = useState(null); const [pages, setPages] = useState(book?.pages || 0);
  const [busy, setBusy] = useState(false); const [pct, setPct] = useState(0);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const pickFile = async (e) => {
    const x = e.target.files[0]; setFile(x || null);
    if (x && /\.pdf$/i.test(x.name)) { try { const d = await pdfjs.getDocument({ data: new Uint8Array(await x.arrayBuffer()) }).promise; setPages(d.numPages); d.destroy(); } catch { setPages(0); } }
  };
  const submit = async (e) => {
    e.preventDefault();
    if (!edit && !file) return toast('Please choose a PDF or EPUB file', 'error');
    const fd = new FormData();
    ['title', 'author', 'description', 'category', 'language', 'publisher', 'publishedDate', 'isbn', 'tags', 'access'].forEach((k) => fd.append(k, f[k] ?? ''));
    fd.append('featured', f.featured); fd.append('published', f.published); fd.append('pages', pages || 0);
    if (file) fd.append('file', file); if (cover) fd.append('cover', cover);
    setBusy(true);
    try {
      await adminApi[edit ? 'put' : 'post'](`/admin/books${edit ? '/' + book.id : ''}`, fd, { onUploadProgress: (p) => setPct(Math.round((p.loaded / (p.total || 1)) * 100)) });
      toast(edit ? 'Book updated' : 'Book uploaded'); onSaved();
    } catch (er) { toast(errMsg(er), 'error'); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} wide title={edit ? 'Edit book' : 'Upload new book'}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Title *"><input className="input" required value={f.title} onChange={set('title')} /></Field>
        <Field label="Author *"><input className="input" required value={f.author} onChange={set('author')} /></Field>
        <Field label="Category *"><select className="input" required value={f.category} onChange={set('category')}><option value="">Select…</option>{cats.map((c) => <option key={c._id} value={c._id}>{c.parent ? '— ' : ''}{c.name}</option>)}</select></Field>
        <Field label="Language"><input className="input" list="langs" value={f.language} onChange={set('language')} /><datalist id="langs">{LANGS.map((l) => <option key={l} value={l} />)}</datalist></Field>
        <Field label="Publisher"><input className="input" value={f.publisher} onChange={set('publisher')} /></Field>
        <Field label="Published date"><input type="date" className="input" value={f.publishedDate} onChange={set('publishedDate')} /></Field>
        <Field label="ISBN"><input className="input" value={f.isbn} onChange={set('isbn')} /></Field>
        <Field label="Tags" hint="Comma separated"><input className="input" value={f.tags} onChange={set('tags')} /></Field>
        <div className="sm:col-span-2"><Field label="Description"><textarea className="input min-h-[6rem]" value={f.description} onChange={set('description')} /></Field></div>
        <Field label={edit ? 'Replace book file (PDF / EPUB)' : 'Book file (PDF / EPUB) *'} hint={pages ? `${pages} pages detected` : undefined}><input type="file" accept=".pdf,.epub,application/pdf,application/epub+zip" className="input" onChange={pickFile} /></Field>
        <Field label={edit ? 'Replace cover image' : 'Cover image'} hint="JPG, PNG or WebP, up to 5 MB"><input type="file" accept="image/jpeg,image/png,image/webp" className="input" onChange={(e) => setCover(e.target.files[0] || null)} /></Field>
        <Field label="Access"><select className="input" value={f.access} onChange={set('access')}><option value="free">Free to read</option><option value="subscription">Subscription only</option></select></Field>
        <div className="flex flex-col justify-end gap-3"><Toggle checked={f.featured} onChange={(v) => setF({ ...f, featured: v })} label="Featured book" /><Toggle checked={f.published} onChange={(v) => setF({ ...f, published: v })} label="Published" /></div>
        <div className="flex items-center justify-end gap-3 sm:col-span-2">
          {busy && <span className="text-sm text-navy-600">Uploading… {pct}%</span>}
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button><button className="btn-gold" disabled={busy}><Upload className="h-4 w-4" />{edit ? 'Save changes' : 'Upload book'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Books() {
  const toast = useToast();
  const [q, setQ] = useState(''); const dq = useDebounced(q);
  const [status, setStatus] = useState(''); const [category, setCategory] = useState(''); const [page, setPage] = useState(1);
  const [form, setForm] = useState(null); const [del, setDel] = useState(null);
  const cats = useFetch(() => adminApi.get('/admin/categories'));
  const { data, loading, reload } = useFetch(() => adminApi.get('/admin/books', { params: { q: dq, status, category, page } }), [dq, status, category, page]);
  useEffect(() => setPage(1), [dq, status, category]);

  const patch = async (b, body) => { try { await adminApi.patch(`/admin/books/${b.id}`, body); reload(); } catch (e) { toast(errMsg(e), 'error'); } };
  const remove = async () => { try { await adminApi.delete(`/admin/books/${del.id}`); toast('Book deleted'); setDel(null); reload(); } catch (e) { toast(errMsg(e), 'error'); } };

  return (
    <>
      <PageHead title="Books" subtitle="Upload and manage your library">
        <SearchBox value={q} onChange={setQ} placeholder="Search books" />
        <select className="input !w-auto" value={category} onChange={(e) => setCategory(e.target.value)}><option value="">All categories</option>{cats.data?.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
        <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All status</option><option value="published">Published</option><option value="draft">Unpublished</option></select>
        <button className="btn-gold" onClick={() => setForm({})}><Plus className="h-4 w-4" /> Upload book</button>
      </PageHead>
      {loading ? <Spinner /> : (
        <>
          <DataTable head={['Book', 'Category', 'Language', 'Access', 'Status', 'Views', 'Added', 'Actions']} empty={!data.items.length && 'No books found. Upload your first book.'}>
            {data.items.map((b) => (
              <tr key={b.id}>
                <td className="td"><div className="flex items-center gap-3"><div className="w-10 shrink-0"><BookCover book={b} /></div><div className="min-w-0"><p className="max-w-[16rem] truncate font-semibold">{b.title}</p><p className="text-xs text-navy-600">{b.author} • {b.format.toUpperCase()} {b.pages ? `• ${b.pages}p` : ''}</p></div></div></td>
                <td className="td">{b.category?.name}</td><td className="td">{b.language}</td>
                <td className="td"><Badge tone={b.access === 'free' ? 'green' : 'gold'}>{b.access === 'free' ? 'free' : 'subscription'}</Badge></td>
                <td className="td"><Badge tone={b.published ? 'green' : 'grey'}>{b.published ? 'published' : 'draft'}</Badge></td>
                <td className="td">{b.views}</td><td className="td whitespace-nowrap">{fmtDate(b.createdAt)}</td>
                <td className="td"><div className="flex gap-1">
                  <Link to={`/read/${b.id}?admin=1`} target="_blank" className="rounded-lg p-2 hover:bg-navy-50" title="Preview in reader"><Eye className="h-4 w-4" /></Link>
                  <button className="rounded-lg p-2 hover:bg-navy-50" title={b.featured ? 'Unfeature' : 'Feature'} onClick={() => patch(b, { featured: !b.featured })}><Star className={`h-4 w-4 ${b.featured ? 'fill-gold-500 text-gold-500' : ''}`} /></button>
                  <button className="rounded-lg p-2 hover:bg-navy-50" title={b.published ? 'Unpublish' : 'Publish'} onClick={() => patch(b, { published: !b.published })}>{b.published ? <EyeOff className="h-4 w-4" /> : <Upload className="h-4 w-4" />}</button>
                  <button className="rounded-lg p-2 hover:bg-navy-50" title="Edit" onClick={() => setForm(b)}><Pencil className="h-4 w-4" /></button>
                  <button className="rounded-lg p-2 text-red-600 hover:bg-red-50" title="Delete" onClick={() => setDel(b)}><Trash2 className="h-4 w-4" /></button></div></td>
              </tr>))}
          </DataTable>
          <Pagination page={data.page} pages={data.pages} onChange={setPage} />
        </>
      )}
      {form && cats.data && <BookForm book={form.id ? form : null} cats={cats.data.filter((c) => c.active || c._id === form.categoryId)} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
      <Modal open={!!del} onClose={() => setDel(null)} title="Delete book?">
        <p className="text-sm">“{del?.title}” and its stored files, bookmarks and reading history will be permanently removed.</p>
        <div className="mt-5 flex justify-end gap-3"><button className="btn-outline" onClick={() => setDel(null)}>Cancel</button><button className="btn-danger" onClick={remove}>Delete</button></div>
      </Modal>
    </>
  );
}
