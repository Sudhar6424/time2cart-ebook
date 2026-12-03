import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ShieldCheck, Smartphone, Sparkles, Languages, ArrowRight } from 'lucide-react';
import { api } from '../api.js';
import { SectionTitle, Spinner, useFetch } from '../components/ui.jsx';
import { BookCover, BookGrid } from '../components/BookCard.jsx';
import { PlanGrid } from './Plans.jsx';
import { CategoryTile } from './Categories.jsx';

function Row({ eyebrow, title, books, to }) {
  if (!books?.length) return null;
  return (
    <section className="container-x py-10">
      <div className="mb-6 flex items-end justify-between gap-4">
        <SectionTitle eyebrow={eyebrow} title={title} />
        {to && <Link to={to} className="hidden items-center gap-1 text-sm font-semibold text-gold-700 hover:underline sm:flex">View all <ArrowRight className="h-4 w-4" /></Link>}
      </div>
      <BookGrid books={books} />
    </section>
  );
}

export default function Home() {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const home = useFetch(() => api.get('/books/home'));
  const cats = useFetch(() => api.get('/categories'));
  const d = home.data;
  const hero = d?.featured?.[0] || d?.recent?.[0];

  return (
    <>
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: 'radial-gradient(60% 80% at 80% 20%, #c9a24b55, transparent), radial-gradient(40% 60% at 10% 90%, #1c376388, transparent)' }} />
        <div className="container-x relative grid items-center gap-10 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.3em] text-gold-400">Read More. Discover More. Learn Everywhere.</p>
            <h1 className="mt-4 text-4xl font-bold leading-tight sm:text-5xl lg:text-6xl">Your World of Books, <span className="text-gold-400">All in One Place</span></h1>
            <p className="mt-5 max-w-xl text-base text-navy-200 sm:text-lg">Discover spiritual wisdom, timeless literature, educational resources and thousands of digital books in one place.</p>
            <form onSubmit={(e) => { e.preventDefault(); nav(`/explore?q=${encodeURIComponent(q)}`); }} className="mt-8 flex max-w-xl overflow-hidden rounded-xl bg-white p-1.5 shadow-lift">
              <div className="flex flex-1 items-center gap-2 px-3 text-navy-900">
                <Search className="h-5 w-5 text-navy-600" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by title, author or category" className="w-full bg-transparent py-2.5 text-sm outline-none" />
              </div>
              <button className="btn-gold">Search</button>
            </form>
            <div className="mt-6"><Link to="/explore" className="btn border border-white/30 text-white hover:border-gold-400 hover:text-gold-300">Explore Books <ArrowRight className="h-4 w-4" /></Link></div>
            {d && <p className="mt-8 flex gap-8 text-sm text-navy-200"><span><b className="font-serif text-2xl text-gold-400">{d.totals.books}</b> Books</span><span><b className="font-serif text-2xl text-gold-400">{d.totals.categories}</b> Categories</span></p>}
          </div>
          <div className="relative mx-auto hidden w-full max-w-sm lg:block">
            {hero ? (
              <Link to={`/books/${hero.id}`} className="block rotate-3 transition duration-500 hover:rotate-0">
                <BookCover book={hero} className="shadow-[0_30px_60px_-15px_rgba(0,0,0,.7)]" />
                <p className="mt-4 text-center text-xs uppercase tracking-[.25em] text-gold-400">Featured Book</p>
              </Link>
            ) : <div className="aspect-[3/4] rounded-xl border border-white/10 bg-white/5" />}
          </div>
        </div>
      </section>

      {home.loading ? <Spinner /> : (
        <>
          <Row eyebrow="Handpicked" title="Featured Books" books={d.featured} to="/explore?featured=true" />
          <Row eyebrow="Trending" title="Popular Books" books={d.popular} to="/explore?sort=popular" />
          <Row eyebrow="New" title="Recently Added" books={d.recent} to="/explore?sort=latest" />
          <Row eyebrow="For you" title="Recommended Books" books={d.recommended} />
          {!d.totals.books && <p className="container-x py-10 text-center text-navy-600">Books will appear here once the library is stocked.</p>}
        </>
      )}

      <section className="bg-white py-14">
        <div className="container-x">
          <div className="mb-8 flex items-end justify-between"><SectionTitle eyebrow="Browse" title="Browse by Categories" />
            <Link to="/categories" className="hidden items-center gap-1 text-sm font-semibold text-gold-700 hover:underline sm:flex">All categories <ArrowRight className="h-4 w-4" /></Link></div>
          {cats.loading ? <Spinner /> : <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{cats.data?.filter((c) => !c.parent).slice(0, 8).map((c) => <CategoryTile key={c.id} c={c} />)}</div>}
        </div>
      </section>

      <section className="container-x py-16">
        <SectionTitle center eyebrow="Subscription Plans" title="Unlock premium books & downloads" subtitle="Simple plans. Pay securely with UPI, cards or net banking." />
        <div className="mt-12"><PlanGrid /></div>
      </section>

      <section className="bg-navy-950 py-16 text-white">
        <div className="container-x">
          <div className="text-center"><p className="text-xs font-semibold uppercase tracking-[.2em] text-gold-400">Why Time2Cart</p><h2 className="mt-1 text-3xl font-bold">Why Choose Time2Cart</h2><div className="gold-rule" /></div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[[ShieldCheck, 'Secure reading', 'Protected online reader with private storage and watermarking.'], [Smartphone, 'Read anywhere', 'A smooth reading experience on mobile, tablet and desktop.'], [Languages, 'Many languages', 'Tamil, English, Sanskrit and more — all in one library.'], [Sparkles, 'Continue reading', 'Your last page and progress are remembered for you.']].map(([I, t, x]) => (
              <div key={t} className="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-gold-500/60">
                <I className="h-8 w-8 text-gold-400" /><h3 className="mt-4 font-sans text-base font-semibold">{t}</h3><p className="mt-1 text-sm text-navy-200">{x}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
