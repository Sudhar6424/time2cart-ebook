import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';

export const PageHead = ({ title, subtitle, children }) => (
  <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-bold">{title}</h1>{subtitle && <p className="text-sm text-navy-600">{subtitle}</p>}</div>
    <div className="flex flex-wrap items-center gap-2">{children}</div>
  </div>
);

export const DataTable = ({ head, children, empty }) => (
  <div className="card overflow-x-auto scroll-thin">
    <table className="w-full min-w-[40rem]">
      <thead className="border-b border-navy-100 bg-navy-50/60"><tr>{head.map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
      <tbody className="divide-y divide-navy-100/70">{children}</tbody>
    </table>
    {empty && <p className="p-8 text-center text-sm text-navy-600">{empty}</p>}
  </div>
);

export const SearchBox = ({ value, onChange, placeholder = 'Search…' }) => (
  <div className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-600" />
    <input className="input !w-56 !pl-9" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></div>
);

export const Field = ({ label, children, hint }) => (
  <div><label className="label">{label}</label>{children}{hint && <p className="mt-1 text-xs text-navy-600">{hint}</p>}</div>
);

export const Toggle = ({ checked, onChange, label }) => (
  <label className="flex cursor-pointer items-center gap-2 text-sm">
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className={`relative h-6 w-11 rounded-full transition ${checked ? 'bg-gold-500' : 'bg-navy-200'}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? 'left-[1.4rem]' : 'left-0.5'}`} />
    </button>{label}
  </label>
);

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
