import { Link } from 'react-router-dom';
import { Lock, BookOpenText } from 'lucide-react';
import { assetUrl } from '../api.js';

const palettes = [['#0a1730', '#1c3763'], ['#142a4d', '#8a6623'], ['#0f2140', '#2d4a7c'], ['#2a1f0a', '#8a6623'], ['#10304a', '#1c3763']];

export function BookCover({ book, className = '' }) {
  const [a, b] = palettes[(book.title.charCodeAt(0) + book.title.length) % palettes.length];
  return (
    <div className={`relative aspect-[3/4] w-full overflow-hidden rounded-lg bg-navy-900 shadow-card ${className}`}>
      {book.coverUrl ? (
        <img src={assetUrl(book.coverUrl)} alt={`Cover of ${book.title}`} loading="lazy" className="h-full w-full object-cover" draggable="false" />
      ) : (
        <div className="flex h-full flex-col justify-between p-4 text-center" style={{ background: `linear-gradient(145deg, ${a}, ${b})` }}>
          <span className="mx-auto h-0.5 w-8 bg-gold-400" />
          <div>
            <p className="font-serif text-base font-bold leading-snug text-white sm:text-lg">{book.title}</p>
            <p className="mt-2 text-[11px] uppercase tracking-widest text-gold-300">{book.author}</p>
          </div>
          <BookOpenText className="mx-auto h-5 w-5 text-gold-400/70" />
        </div>
      )}
      <span className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/30 to-transparent" />
    </div>
  );
}

export default function BookCard({ book }) {
  return (
    <Link to={`/books/${book.id}`} className="group block animate-fadeUp">
      <div className="relative transition duration-300 group-hover:-translate-y-1.5 group-hover:drop-shadow-xl">
        <BookCover book={book} />
        {book.access === 'subscription'
          ? <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-navy-950/85 px-2 py-0.5 text-[10px] font-semibold text-gold-300"><Lock className="h-3 w-3" /> Premium</span>
          : <span className="absolute right-2 top-2 rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-navy-950">FREE</span>}
      </div>
      <div className="mt-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-gold-600">{book.category?.name}</p>
        <h3 className="mt-0.5 line-clamp-2 font-serif text-base font-semibold leading-snug group-hover:text-gold-700">{book.title}</h3>
        <p className="mt-0.5 text-sm text-navy-600">{book.author}</p>
        <span className="mt-2 inline-block text-xs font-semibold text-navy-800 underline-offset-4 group-hover:underline">Read now →</span>
      </div>
    </Link>
  );
}

export const BookGrid = ({ books }) => (
  <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
    {books.map((b) => <BookCard key={b.id} book={b} />)}
  </div>
);
