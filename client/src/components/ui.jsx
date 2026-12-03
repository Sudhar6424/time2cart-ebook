import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Loader2, X, ChevronLeft, ChevronRight, CheckCircle2, AlertCircle } from 'lucide-react';

export const Spinner = ({ className = '' }) => (
  <div className={`flex items-center justify-center py-16 text-gold-600 ${className}`}><Loader2 className="h-7 w-7 animate-spin" /></div>
);

export const Empty = ({ icon: Icon, title, text, children }) => (
  <div className="flex flex-col items-center rounded-2xl border border-dashed border-navy-200 bg-white/60 px-6 py-14 text-center">
    {Icon && <Icon className="mb-3 h-10 w-10 text-gold-500" />}
    <h3 className="text-lg font-semibold">{title}</h3>
    {text && <p className="mt-1 max-w-md text-sm text-navy-600">{text}</p>}
    {children && <div className="mt-4">{children}</div>}
  </div>
);

const tones = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200', red: 'bg-red-50 text-red-700 ring-red-200',
  gold: 'bg-gold-50 text-gold-700 ring-gold-300', navy: 'bg-navy-50 text-navy-700 ring-navy-200', grey: 'bg-slate-100 text-slate-600 ring-slate-200',
};
export const Badge = ({ tone = 'grey', children }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ring-1 ring-inset ${tones[tone]}`}>{children}</span>
);
export const statusTone = (s) => ({ active: 'green', success: 'green', completed: 'green', verified: 'green', published: 'green', authorized: 'gold', created: 'gold', expired: 'red', failed: 'red', revoked: 'red', denied: 'red', deactivated: 'grey', free: 'grey', draft: 'grey' }[s] || 'grey');

export function Modal({ open, onClose, title, children, wide }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-navy-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`animate-fadeUp max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-lift sm:rounded-2xl ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-navy-100 bg-white px-5 py-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button onClick={onClose} className="rounded-full p-1 text-navy-600 hover:bg-navy-50" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function Pagination({ page, pages, onChange }) {
  if (!pages || pages < 2) return null;
  return (
    <div className="mt-6 flex items-center justify-center gap-3 text-sm">
      <button className="btn-outline btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft className="h-4 w-4" /> Prev</button>
      <span className="text-navy-600">Page {page} of {pages}</span>
      <button className="btn-outline btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next <ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}

export const SectionTitle = ({ eyebrow, title, subtitle, center }) => (
  <div className={center ? 'text-center' : ''}>
    {eyebrow && <p className="text-xs font-semibold uppercase tracking-[.2em] text-gold-600">{eyebrow}</p>}
    <h2 className="mt-1 text-2xl font-bold text-navy-900 sm:text-3xl">{title}</h2>
    {center && <div className="gold-rule" />}
    {subtitle && <p className="mt-2 max-w-2xl text-navy-600 sm:text-base text-sm" style={center ? { marginInline: 'auto' } : {}}>{subtitle}</p>}
  </div>
);

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, type = 'success') => {
    const id = Math.random();
    setItems((s) => [...s, { id, message, type }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,22rem)] flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto animate-fadeUp flex items-start gap-2 rounded-xl bg-navy-900 px-4 py-3 text-sm text-white shadow-lift">
            {t.type === 'error' ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-gold-400" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useFetch(fn, deps = []) {
  const [state, set] = useState({ data: null, loading: true, error: null });
  const load = useCallback(() => {
    set((s) => ({ ...s, loading: true }));
    return fn().then((r) => set({ data: r.data, loading: false, error: null }))
      .catch((e) => set({ data: null, loading: false, error: e?.response?.data?.message || 'Failed to load' }));
    // eslint-disable-next-line
  }, deps);
  useEffect(() => { load(); }, [load]);
  return { ...state, reload: load };
}
