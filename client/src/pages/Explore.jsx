import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SearchX } from 'lucide-react';
import { api } from '../api.js';
import { Empty, Pagination, SectionTitle, Spinner, useFetch } from '../components/ui.jsx';
import { BookGrid } from '../components/BookCard.jsx';

export default function Explore() {
  const [sp, setSp] = useSearchParams();
  const get = (k) => sp.get(k) || '';
  const [q, setQ] = useState(get('q'));
  const input = useRef();
  const cats = useFetch(() => api.get('/categories'));
  const langs = useFetch(() => api.get('/languages'));
  const params = { q: get('q'), category: get('category'), language: get('language'), access: get('access'), sort: get('sort') || 'latest', featured: get('featured'), page: get('page') || 1, limit: 15 };
  const key = JSON.stringify(params);
  const { data, loading } = useFetch(() => api.get('/books', { params }), [key]);

  useEffect(() => { if (sp.get('focus')) input.current?.focus(); }, [sp]);
  useEffect(() => setQ(get('q')), [sp.get('q')]); // eslint-disable-line

  const update = (patch) => {
    const n = new URLSearchParams(sp);
    Object.entries({ page: '', ...patch }).forEach(([k, v]) => (v ? n.set(k, v) : n.delete(k)));
    n.delete('focus'); setSp(n);
  };
  const sel = 'input !w-auto min-w-[9rem]';

  return (
    <div className="container-x py-10">
      <SectionTitle eyebrow="Library" title="Explore Books" subtitle={data ? `${data.total} book${data.total === 1 ? '' : 's'} found` : ' '} />
      <div className="card mt-6 flex flex-wrap items-center gap-3 p-4">
        <form className="flex min-w-[14rem] flex-1 items-center gap-2" onSubmit={(e) => { e.preventDefault(); update({ q }); }}>
          <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-600" />
            <input ref={input} className="input !pl-9" placeholder="Title, author, tag or category" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <button className="btn-navy">Search</button>
        </form>
        <select className={sel} value={get('category')} onChange={(e) => update({ category: e.target.value })}>
          <option value="">All categories</option>{cats.data?.map((c) => <option key={c.id} value={c.slug}>{c.parent ? '— ' : ''}{c.name}</option>)}
        </select>
        <select className={sel} value={get('language')} onChange={(e) => update({ language: e.target.value })}>
          <option value="">All languages</option>{langs.data?.map((l) => <option key={l}>{l}</option>)}
        </select>
        <select className={sel} value={get('access')} onChange={(e) => update({ access: e.target.value })}>
          <option value="">Free & Premium</option><option value="free">Free</option><option value="subscription">Premium</option>
        </select>
        <select className={sel} value={get('sort') || 'latest'} onChange={(e) => update({ sort: e.target.value })}>
          <option value="latest">Newest</option><option value="popular">Most popular</option><option value="title">Title A–Z</option>
        </select>
      </div>
      <div className="mt-8">
        {loading ? <Spinner /> : data?.items.length ? (
          <><BookGrid books={data.items} /><Pagination page={data.page} pages={data.pages} onChange={(p) => { update({ page: String(p) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} /></>
        ) : <Empty icon={SearchX} title="No books found" text="Try a different search term or clear the filters." />}
      </div>
    </div>
  );
}
