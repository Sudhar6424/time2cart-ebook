import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import * as pdfjs from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import ePub from 'epubjs';
import { ArrowLeft, Bookmark, BookmarkCheck, ChevronLeft, ChevronRight, Lock, Maximize2, Minimize2, Search, ShieldAlert, X, ZoomIn, ZoomOut } from 'lucide-react';
import { API_BASE, adminApi, api, errMsg } from '../api.js';
import { Spinner, useToast } from '../components/ui.jsx';
import { useSession } from '../session.jsx';

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

/* ------------------------------------------------------------------ progress & bookmarks */
const ls = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* ignore */ } },
};

function useProgress(bookId, member) {
  const timer = useRef();
  return useCallback((page, percent, cfi = '') => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      ls.set(`t2c_prog_${bookId}`, { page, percent, cfi });
      if (member) api.put('/library/progress', { bookId, page, progress: percent, cfi }).catch(() => {});
    }, 700);
  }, [bookId, member]);
}

function useBookmarks(bookId, member) {
  const key = `t2c_bm_${bookId}`;
  const [items, setItems] = useState([]);
  useEffect(() => {
    if (member) api.get('/library/bookmarks', { params: { bookId } }).then((r) => setItems(r.data)).catch(() => {});
    else setItems(ls.get(key, []));
  }, [bookId, member, key]);
  const add = async (b) => {
    if (member) { const { data } = await api.post('/library/bookmarks', { bookId, ...b }); setItems((s) => [{ ...data }, ...s]); }
    else { const n = [{ _id: String(Date.now()), ...b }, ...items]; setItems(n); ls.set(key, n); }
  };
  const remove = async (id) => {
    if (member) await api.delete(`/library/bookmarks/${id}`);
    const n = items.filter((x) => x._id !== id); setItems(n); if (!member) ls.set(key, n);
  };
  return { items, add, remove };
}

/* ------------------------------------------------------------------ watermark */
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const watermarkBg = (text) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="240"><text transform="rotate(-24 210 120)" x="20" y="130" font-family="Arial" font-size="15" font-weight="600" fill="#0a1730" fill-opacity="0.14">${esc(text)}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

/* ------------------------------------------------------------------ shell: protection + toolbar + panels */
function Shell({ title, session, backTo, info, onPrev, onNext, zoom, pageInput, search, bookmarks, blurOnBlur, children }) {
  const rootRef = useRef();
  const [full, setFull] = useState(false);
  const [veil, setVeil] = useState(false);
  const [panel, setPanel] = useState(null); // 'search' | 'bookmarks'
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const toast = useToast();

  useEffect(() => {
    const stop = (e) => e.preventDefault();
    const key = (e) => {
      const k = e.key?.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && ['s', 'p', 'c', 'x', 'a', 'u'].includes(k) || (mod && e.shiftKey && ['i', 'j', 'c', 's'].includes(k)) || k === 'f12' || k === 'printscreen') {
        e.preventDefault(); e.stopPropagation();
        if (k === 'printscreen') { navigator.clipboard?.writeText(' ').catch(() => {}); setVeil(true); setTimeout(() => setVeil(false), 1800); }
        else toast('This action is disabled in the protected reader.', 'error');
      }
    };
    const vis = () => document.hidden && setVeil(true);
    const blur = () => blurOnBlur && setVeil(true);
    const fs = () => setFull(!!document.fullscreenElement);
    document.addEventListener('contextmenu', stop); document.addEventListener('copy', stop); document.addEventListener('cut', stop);
    document.addEventListener('dragstart', stop); document.addEventListener('selectstart', stop);
    window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true); window.addEventListener('beforeprint', stop);
    document.addEventListener('visibilitychange', vis); window.addEventListener('blur', blur); document.addEventListener('fullscreenchange', fs);
    return () => {
      document.removeEventListener('contextmenu', stop); document.removeEventListener('copy', stop); document.removeEventListener('cut', stop);
      document.removeEventListener('dragstart', stop); document.removeEventListener('selectstart', stop);
      window.removeEventListener('keydown', key, true); window.removeEventListener('keyup', key, true); window.removeEventListener('beforeprint', stop);
      document.removeEventListener('visibilitychange', vis); window.removeEventListener('blur', blur); document.removeEventListener('fullscreenchange', fs);
    };
  }, [blurOnBlur, toast]);

  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : rootRef.current?.requestFullscreen?.().catch(() => toast('Full screen is not supported here', 'error')));
  const runSearch = async (e) => {
    e.preventDefault(); if (!q.trim()) return;
    setSearching(true); setResults(null);
    try { setResults(await search(q.trim())); } catch { setResults([]); } finally { setSearching(false); }
  };
  const bg = useMemo(() => watermarkBg(session.watermark), [session.watermark]);
  const tb = 'rounded-lg p-2 text-white/90 transition hover:bg-white/10 disabled:opacity-30';

  return (
    <div ref={rootRef} className="protected protected-root fixed inset-0 flex flex-col bg-slate-800 text-white">
      <div className="flex items-center gap-1 bg-navy-950 px-2 py-1.5 shadow-lg sm:gap-2 sm:px-4">
        <Link to={backTo} className={tb} aria-label="Back"><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="min-w-0 flex-1 truncate font-sans text-sm font-semibold sm:text-base">{title}</h1>
        {pageInput}
        <div className="hidden items-center sm:flex">
          <button className={tb} onClick={zoom.out} aria-label="Zoom out"><ZoomOut className="h-5 w-5" /></button>
          <span className="w-12 text-center text-xs tabular-nums">{zoom.label}</span>
          <button className={tb} onClick={zoom.in} aria-label="Zoom in"><ZoomIn className="h-5 w-5" /></button>
        </div>
        <button className={tb} onClick={() => setPanel(panel === 'search' ? null : 'search')} aria-label="Search in book"><Search className="h-5 w-5" /></button>
        <button className={tb} onClick={bookmarks.toggle} aria-label="Bookmark this page">{bookmarks.current ? <BookmarkCheck className="h-5 w-5 text-gold-400" /> : <Bookmark className="h-5 w-5" />}</button>
        <button className={tb + ' hidden sm:block'} onClick={() => setPanel(panel === 'bookmarks' ? null : 'bookmarks')} aria-label="Bookmarks list"><span className="text-xs font-semibold">{bookmarks.items.length}</span></button>
        <button className={tb} onClick={toggleFull} aria-label="Full screen">{full ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}</button>
      </div>
      <div className="h-1 bg-navy-900"><div className="h-full bg-gold-500 transition-all" style={{ width: `${info.percent}%` }} /></div>

      <div className="relative flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {children}
          <button className="absolute left-1 top-1/2 z-20 -translate-y-1/2 rounded-full bg-navy-950/60 p-2 hover:bg-navy-950 sm:left-3" onClick={onPrev} aria-label="Previous"><ChevronLeft className="h-6 w-6" /></button>
          <button className="absolute right-1 top-1/2 z-20 -translate-y-1/2 rounded-full bg-navy-950/60 p-2 hover:bg-navy-950 sm:right-3" onClick={onNext} aria-label="Next"><ChevronRight className="h-6 w-6" /></button>
          <div className="pointer-events-none absolute inset-0 z-10" style={{ backgroundImage: bg, backgroundRepeat: 'repeat' }} aria-hidden />
        </div>
        {panel && (
          <aside className="absolute inset-y-0 right-0 z-30 flex w-full max-w-sm flex-col border-l border-white/10 bg-navy-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3"><b className="font-sans text-sm">{panel === 'search' ? 'Search in book' : 'Bookmarks'}</b><button onClick={() => setPanel(null)} aria-label="Close panel"><X className="h-5 w-5" /></button></div>
            {panel === 'search' ? (
              <div className="flex min-h-0 flex-1 flex-col p-4">
                <form onSubmit={runSearch} className="flex gap-2"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search text…" className="min-w-0 flex-1 rounded-lg bg-white/10 px-3 py-2 text-sm outline-none placeholder:text-white/50 focus:ring-2 focus:ring-gold-500" /><button className="btn-gold btn-sm">Go</button></form>
                <div className="scroll-thin mt-3 flex-1 space-y-2 overflow-y-auto">
                  {searching && <p className="text-sm text-white/70">Searching…</p>}
                  {results && !results.length && <p className="text-sm text-white/70">No matches found.</p>}
                  {results?.map((r, i) => <button key={i} onClick={() => { r.go(); if (window.innerWidth < 640) setPanel(null); }} className="block w-full rounded-lg bg-white/5 p-3 text-left text-xs hover:bg-white/10"><b className="text-gold-400">{r.label}</b><span className="mt-1 block text-white/80">{r.snippet}</span></button>)}
                </div>
              </div>
            ) : (
              <div className="scroll-thin flex-1 space-y-2 overflow-y-auto p-4">
                {!bookmarks.items.length && <p className="text-sm text-white/70">No bookmarks yet. Tap the bookmark icon to save your place.</p>}
                {bookmarks.items.map((b) => (
                  <div key={b._id} className="flex items-center gap-2 rounded-lg bg-white/5 p-3 text-sm">
                    <button className="flex-1 text-left hover:text-gold-300" onClick={() => { bookmarks.go(b); setPanel(null); }}>{b.label || `Page ${b.page}`}</button>
                    <button onClick={() => bookmarks.remove(b._id)} aria-label="Remove bookmark"><X className="h-4 w-4 text-white/60 hover:text-red-300" /></button>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
        {veil && (
          <div onClick={() => setVeil(false)} className="absolute inset-0 z-40 flex cursor-pointer flex-col items-center justify-center bg-navy-950 text-center">
            <ShieldAlert className="h-12 w-12 text-gold-400" /><p className="mt-3 font-semibold">Content hidden for protection</p><p className="mt-1 text-sm text-white/70">Click here to continue reading.</p>
          </div>
        )}
      </div>
      <div className="bg-navy-950 px-4 py-1.5 text-center text-xs text-white/70">{info.label}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ PDF */
function PdfView({ data, session, bookId, member, backTo }) {
  const saveProgress = useProgress(bookId, member);
  const bm = useBookmarks(bookId, member);
  const start = session.progress?.page || ls.get(`t2c_prog_${bookId}`, {}).page || 1;
  const [pdf, setPdf] = useState(null);
  const [page, setPage] = useState(start);
  const [zoom, setZoom] = useState(1);
  const [err, setErr] = useState('');
  const [pageText, setPageText] = useState('');
  const canvas = useRef(); const wrap = useRef(); const textCache = useRef({}); const touch = useRef(null);
  const [width, setWidth] = useState(800);

  useEffect(() => {
    let task; let dead = false;
    task = pdfjs.getDocument({ data: new Uint8Array(data), isEvalSupported: false, disableFontFace: false });
    task.promise.then((d) => { if (!dead) { setPdf(d); setPage((p) => Math.min(Math.max(1, p), d.numPages)); } }).catch(() => setErr('This PDF could not be opened.'));
    return () => { dead = true; task.destroy(); };
  }, [data]);

  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth)); ro.observe(el); setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [pdf]);

  useEffect(() => {
    if (!pdf) return;
    let task; let dead = false;
    (async () => {
      const pg = await pdf.getPage(page);
      const base = pg.getViewport({ scale: 1 });
      const scale = Math.max(0.3, ((width - 24) / base.width) * zoom);
      const vp = pg.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      const c = canvas.current; if (!c || dead) return;
      c.width = Math.floor(vp.width * ratio); c.height = Math.floor(vp.height * ratio);
      c.style.width = `${Math.floor(vp.width)}px`; c.style.height = `${Math.floor(vp.height)}px`;
      const ctx = c.getContext('2d');
      task = pg.render({ canvasContext: ctx, viewport: vp, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null });
      await task.promise;
      if (dead) return;
      // burn the watermark into the pixels as well as the overlay
      ctx.save(); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.globalAlpha = 0.1; ctx.fillStyle = '#0a1730'; ctx.font = '600 13px Arial';
      ctx.rotate(-0.42);
      for (let y = 0; y < vp.height + 400; y += 120) for (let x = -300; x < vp.width + 100; x += 380) ctx.fillText(session.watermark, x, y);
      ctx.restore();
    })().catch((e) => { if (e?.name !== 'RenderingCancelledException') console.debug(e); });
    wrap.current?.scrollTo({ top: 0 });
    return () => { dead = true; task?.cancel(); };
  }, [pdf, page, zoom, width, session.watermark]);

  useEffect(() => {
    if (!pdf) return;
    saveProgress(page, Math.round((page / pdf.numPages) * 100));
  }, [page, pdf]); // eslint-disable-line

  const total = pdf?.numPages || session.pages || 1;
  const go = useCallback((p) => setPage((c) => Math.min(Math.max(1, typeof p === 'function' ? p(c) : p), pdf?.numPages || 1)), [pdf]);
  useEffect(() => {
    const k = (e) => { if (e.target.tagName === 'INPUT') return; if (['ArrowRight', 'PageDown'].includes(e.key)) go((p) => p + 1); if (['ArrowLeft', 'PageUp'].includes(e.key)) go((p) => p - 1); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [go]);

  const getText = async (n) => {
    if (textCache.current[n] === undefined) { const p = await pdf.getPage(n); const t = await p.getTextContent(); textCache.current[n] = t.items.map((i) => i.str).join(' '); }
    return textCache.current[n];
  };
  const search = async (q) => {
    const out = []; const low = q.toLowerCase();
    for (let n = 1; n <= pdf.numPages && out.length < 60; n++) {
      const t = await getText(n); const i = t.toLowerCase().indexOf(low);
      if (i >= 0) out.push({ label: `Page ${n}`, snippet: '…' + t.slice(Math.max(0, i - 40), i + q.length + 60) + '…', go: () => setPage(n) });
    }
    return out;
  };

  const cur = bm.items.find((b) => b.page === page);
  const [pgIn, setPgIn] = useState(String(page));
  useEffect(() => setPgIn(String(page)), [page]);
  useEffect(() => { // keep last-page text for screen readers? (not exposed) -> clear
    setPageText('');
  }, [page]);

  if (err) return <ReaderError message={err} backTo={backTo} />;
  if (!pdf) return <div className="fixed inset-0 bg-navy-950"><Spinner className="min-h-screen" /></div>;

  return (
    <Shell title={session.title} session={session} backTo={backTo} blurOnBlur
      info={{ percent: (page / total) * 100, label: `Page ${page} of ${total} • ${Math.round((page / total) * 100)}% read` }}
      onPrev={() => go(page - 1)} onNext={() => go(page + 1)}
      zoom={{ in: () => setZoom((z) => Math.min(3, +(z + 0.2).toFixed(1))), out: () => setZoom((z) => Math.max(0.5, +(z - 0.2).toFixed(1))), label: `${Math.round(zoom * 100)}%` }}
      pageInput={<form className="flex items-center gap-1 text-xs" onSubmit={(e) => { e.preventDefault(); go(parseInt(pgIn) || page); }}>
        <input value={pgIn} onChange={(e) => setPgIn(e.target.value.replace(/\D/g, ''))} onBlur={() => setPgIn(String(page))} className="w-10 rounded bg-white/10 px-1 py-1 text-center outline-none focus:ring-1 focus:ring-gold-500" aria-label="Page number" /><span>/ {total}</span></form>}
      search={search}
      bookmarks={{ items: bm.items, current: !!cur, remove: bm.remove, go: (b) => go(b.page),
        toggle: () => (cur ? bm.remove(cur._id) : bm.add({ page, label: `Page ${page}` })) }}>
      <div ref={wrap} className="scroll-thin h-full overflow-auto p-3 text-center"
        onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { if (zoom <= 1 && touch.current != null) { const dx = e.changedTouches[0].clientX - touch.current; if (Math.abs(dx) > 70) go(page + (dx < 0 ? 1 : -1)); } touch.current = null; }}>
        <canvas ref={canvas} className="mx-auto rounded bg-white shadow-2xl" aria-label={`Page ${page}`} />
      </div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ EPUB */
function EpubView({ data, session, bookId, member, backTo }) {
  const saveProgress = useProgress(bookId, member);
  const bm = useBookmarks(bookId, member);
  const host = useRef(); const R = useRef({}); const toast = useToast();
  const [ready, setReady] = useState(false);
  const [loc, setLoc] = useState({ cfi: '', percent: 0, index: 1 });
  const [font, setFont] = useState(100);
  const [err, setErr] = useState('');

  useEffect(() => {
    let dead = false;
    const book = ePub(data.slice(0));
    const rendition = book.renderTo(host.current, { width: '100%', height: '100%', flow: 'paginated', spread: 'none', allowScriptedContent: false });
    R.current = { book, rendition };
    rendition.themes.default({ body: { 'user-select': 'none', '-webkit-user-select': 'none', 'line-height': '1.7', padding: '0 8px' }, img: { 'max-width': '100%' } });
    rendition.hooks.content.register((contents) => {
      const d = contents.document;
      const stop = (e) => e.preventDefault();
      ['contextmenu', 'copy', 'cut', 'dragstart', 'selectstart'].forEach((ev) => d.addEventListener(ev, stop));
      d.addEventListener('keydown', (e) => {
        const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
        if ((mod && ['s', 'p', 'c', 'x', 'a', 'u'].includes(k)) || k === 'f12') e.preventDefault();
        if (e.key === 'ArrowRight') rendition.next(); if (e.key === 'ArrowLeft') rendition.prev();
      });
    });
    const saved = session.progress?.cfi || ls.get(`t2c_prog_${bookId}`, {}).cfi;
    rendition.display(saved || undefined).then(() => !dead && setReady(true)).catch(() => setErr('This EPUB could not be opened.'));
    rendition.on('relocated', (l) => {
      const cfi = l.start.cfi; const pct = book.locations?.length() ? Math.round(book.locations.percentageFromCfi(cfi) * 100) : Math.round((l.start.percentage || 0) * 100);
      const index = book.locations?.length() ? book.locations.locationFromCfi(cfi) + 1 : 1;
      setLoc({ cfi, percent: pct, index });
      saveProgress(index, pct, cfi);
    });
    book.ready.then(() => book.locations.generate(1200)).then(() => { if (!dead && rendition.currentLocation()) { const l = rendition.currentLocation(); const cfi = l.start.cfi; setLoc({ cfi, percent: Math.round(book.locations.percentageFromCfi(cfi) * 100), index: book.locations.locationFromCfi(cfi) + 1 }); } }).catch(() => {});
    return () => { dead = true; try { rendition.destroy(); book.destroy(); } catch { /* ignore */ } };
  }, [data]); // eslint-disable-line

  useEffect(() => { R.current.rendition?.themes.fontSize(`${font}%`); }, [font, ready]);
  useEffect(() => {
    const k = (e) => { if (e.key === 'ArrowRight') R.current.rendition?.next(); if (e.key === 'ArrowLeft') R.current.rendition?.prev(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  const search = async (q) => {
    const { book, rendition } = R.current; const out = [];
    for (const item of book.spine.spineItems) {
      if (out.length >= 60) break;
      try { await item.load(book.load.bind(book)); (item.find(q) || []).slice(0, 5).forEach((m) => out.push({ label: `Section ${item.index + 1}`, snippet: '…' + m.excerpt + '…', go: () => rendition.display(m.cfi) })); } finally { item.unload(); }
    }
    return out;
  };
  const cur = bm.items.find((b) => b.cfi === loc.cfi);
  if (err) return <ReaderError message={err} backTo={backTo} />;

  return (
    <Shell title={session.title} session={session} backTo={backTo}
      info={{ percent: loc.percent, label: `${loc.percent}% read${R.current.book?.locations?.length() ? ` • Location ${loc.index}` : ''}` }}
      onPrev={() => R.current.rendition?.prev()} onNext={() => R.current.rendition?.next()}
      zoom={{ in: () => setFont((f) => Math.min(220, f + 10)), out: () => setFont((f) => Math.max(70, f - 10)), label: `${font}%` }}
      search={search}
      bookmarks={{ items: bm.items, current: !!cur, remove: bm.remove, go: (b) => R.current.rendition.display(b.cfi),
        toggle: () => { if (cur) return bm.remove(cur._id); if (!loc.cfi) return toast('Open a page first', 'error'); bm.add({ page: loc.index, cfi: loc.cfi, label: `${loc.percent}% • Location ${loc.index}` }); } }}>
      <div className="h-full bg-white"><div ref={host} className="mx-auto h-full w-full max-w-3xl" />{!ready && <Spinner className="absolute inset-0 bg-white/80" />}</div>
    </Shell>
  );
}

/* ------------------------------------------------------------------ page */
function ReaderError({ message, code, backTo }) {
  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center bg-navy-950 p-6 text-center text-white">
      <Lock className="h-12 w-12 text-gold-400" />
      <h1 className="mt-4 text-2xl font-bold">{code === 'SUBSCRIPTION_REQUIRED' ? 'Premium book' : 'Unable to open this book'}</h1>
      <p className="mt-2 max-w-md text-navy-200">{message}</p>
      <div className="mt-6 flex gap-3">
        {['SUBSCRIPTION_REQUIRED', 'CATEGORY_NOT_ALLOWED'].includes(code) && <Link to="/plans" className="btn-gold">View subscription plans</Link>}
        <Link to={backTo} className="btn border border-white/30 text-white hover:border-gold-400">Back</Link>
      </div>
    </div>
  );
}

export default function Reader() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const admin = sp.get('admin') === '1';
  const { me, ready: sessionReady } = useSession();
  const [state, setState] = useState({ loading: true });
  const backTo = admin ? '/admin/books' : `/books/${id}`;

  useEffect(() => {
    if (!sessionReady) return;
    let dead = false;
    (async () => {
      try {
        const { data: s } = await (admin ? adminApi : api).post(`/books/${id}/read-session`);
        const { data } = await axios.get(API_BASE + s.streamUrl, { responseType: 'arraybuffer' });
        if (!dead) setState({ session: s, data });
      } catch (e) {
        if (!dead) setState({ error: errMsg(e), code: e?.response?.data?.code });
      }
    })();
    return () => { dead = true; };
  }, [id, admin, sessionReady]);

  useEffect(() => { document.title = state.session ? `${state.session.title} • Time2Cart` : 'Reader • Time2Cart'; }, [state.session]);

  if (state.loading) return <div className="fixed inset-0 bg-navy-950"><Spinner className="min-h-screen" /></div>;
  if (state.error) return <ReaderError message={state.error} code={state.code} backTo={backTo} />;
  const props = { data: state.data, session: state.session, bookId: id, member: !!me && !admin, backTo };
  return state.session.format === 'epub' ? <EpubView {...props} /> : <PdfView {...props} />;
}
