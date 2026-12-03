import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { BookOpen, Download, Lock, Globe2, Layers, Building2, Calendar, Hash } from 'lucide-react';
import { API_BASE, api, errMsg, fmtDate } from '../api.js';
import { Badge, Empty, Spinner, useFetch, useToast } from '../components/ui.jsx';
import { BookCover, BookGrid } from '../components/BookCard.jsx';
import { useSession } from '../session.jsx';

export default function BookDetails() {
  const { id } = useParams();
  const { data: b, loading, error } = useFetch(() => api.get(`/books/${id}`), [id]);
  const { me } = useSession();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  if (loading) return <Spinner className="min-h-[50vh]" />;
  if (error) return <div className="container-x py-16"><Empty title="Book not found" text="This book may have been removed or unpublished."><Link to="/explore" className="btn-navy">Explore books</Link></Empty></div>;

  const download = async () => {
    if (!me) { toast('Downloads are available to subscribers. Choose a plan to get started.', 'error'); return; }
    setBusy(true);
    try {
      const { data } = await api.post('/library/downloads', { bookId: b.id });
      const a = document.createElement('a'); a.href = API_BASE + data.url; a.click();
      toast('Download authorised — check your downloads.');
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  };

  const meta = [[Globe2, 'Language', b.language], [Layers, 'Pages', b.pages || '—'], [Building2, 'Publisher', b.publisher], [Calendar, 'Published', b.publishedDate && fmtDate(b.publishedDate)], [Hash, 'ISBN', b.isbn]].filter((m) => m[2]);

  return (
    <div className="container-x py-10">
      <nav className="mb-6 text-sm text-navy-600"><Link to="/explore" className="hover:text-gold-700">Books</Link> / <Link to={`/explore?category=${b.category?.slug}`} className="hover:text-gold-700">{b.category?.name}</Link></nav>
      <div className="grid gap-10 md:grid-cols-[18rem_1fr]">
        <div className="mx-auto w-full max-w-[18rem] md:mx-0"><BookCover book={b} className="shadow-lift" /></div>
        <div>
          <div className="flex flex-wrap gap-2"><Badge tone="navy">{b.category?.name}</Badge><Badge tone={b.access === 'free' ? 'green' : 'gold'}>{b.access === 'free' ? 'Free to read' : 'Premium'}</Badge><Badge>{b.format}</Badge></div>
          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">{b.title}</h1>
          <p className="mt-1 text-lg text-navy-600">by {b.author}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to={`/read/${b.id}`} className="btn-gold"><BookOpen className="h-4 w-4" /> Read Now</Link>
            <button className="btn-navy" onClick={download} disabled={busy}><Download className="h-4 w-4" /> {busy ? 'Authorising…' : 'Download'}</button>
            {!me && <Link to="/plans" className="btn-outline"><Lock className="h-4 w-4" /> View plans</Link>}
          </div>
          <p className="mt-3 text-xs text-navy-600">Reading is {b.access === 'free' ? 'free for everyone' : 'included with an active subscription'}. Downloads require an active subscription.</p>
          <p className="mt-6 whitespace-pre-line leading-relaxed text-navy-800">{b.description || 'No description available.'}</p>
          <dl className="mt-6 grid grid-cols-2 gap-4 rounded-2xl bg-white p-5 shadow-card sm:grid-cols-3">
            {meta.map(([I, k, v]) => <div key={k}><dt className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-navy-600"><I className="h-3.5 w-3.5 text-gold-600" />{k}</dt><dd className="mt-0.5 text-sm font-medium">{v}</dd></div>)}
          </dl>
          {b.tags?.length > 0 && <div className="mt-4 flex flex-wrap gap-2">{b.tags.map((t) => <Link key={t} to={`/explore?q=${t}`} className="rounded-full bg-navy-50 px-3 py-1 text-xs text-navy-700 hover:bg-gold-100">#{t}</Link>)}</div>}
        </div>
      </div>
      {b.related?.length > 0 && <section className="mt-16"><h2 className="mb-6 text-2xl font-bold">More in {b.category?.name}</h2><BookGrid books={b.related} /></section>}
    </div>
  );
}
