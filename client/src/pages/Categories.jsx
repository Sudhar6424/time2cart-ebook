import { Link } from 'react-router-dom';
import { Library } from 'lucide-react';
import { api, assetUrl } from '../api.js';
import { SectionTitle, Spinner, useFetch } from '../components/ui.jsx';

export function CategoryTile({ c }) {
  return (
    <Link to={`/explore?category=${c.slug}`} className="group relative block overflow-hidden rounded-2xl bg-navy-900 p-5 text-white shadow-card transition hover:-translate-y-1 hover:shadow-lift">
      {c.imageUrl && <img src={assetUrl(c.imageUrl)} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30 transition group-hover:scale-105 group-hover:opacity-40" />}
      <div className="relative flex min-h-[5.5rem] flex-col justify-between">
        <Library className="h-6 w-6 text-gold-400" />
        <div><h3 className="font-serif text-lg font-semibold leading-tight">{c.name}</h3><p className="text-xs text-navy-200">{c.bookCount} book{c.bookCount === 1 ? '' : 's'}</p></div>
      </div>
    </Link>
  );
}

export default function Categories() {
  const { data, loading } = useFetch(() => api.get('/categories'));
  const top = data?.filter((c) => !c.parent) || [];
  return (
    <div className="container-x py-12">
      <SectionTitle eyebrow="Browse" title="Book Categories" subtitle="From devotional songs to science — find what you want to read." />
      {loading ? <Spinner /> : (
        <div className="mt-8 space-y-10">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{top.map((c) => <CategoryTile key={c.id} c={c} />)}</div>
          {top.filter((p) => data.some((c) => String(c.parent) === String(p.id))).map((p) => (
            <div key={p.id}><h3 className="mb-3 text-xl font-semibold">{p.name} — subcategories</h3>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">{data.filter((c) => String(c.parent) === String(p.id)).map((c) => <CategoryTile key={c.id} c={c} />)}</div></div>
          ))}
        </div>
      )}
    </div>
  );
}
