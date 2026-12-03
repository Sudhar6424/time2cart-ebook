import { Router } from 'express';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { Book, Category, SubscriptionPlan, ContactMessage, ReadingHistory, User } from '../models/index.js';
import { identify } from '../middleware/auth.js';
import { wrap, HttpError, str, escapeRegex, publicBook, sign, verify, getActiveSub, categoryAllowed } from '../utils/helpers.js';
import { storage } from '../utils/storage.js';

const r = Router();
const isId = (id) => mongoose.isValidObjectId(id);
const POP = { path: 'category', select: 'name slug' };
const SEL = '-fileKey -coverKey';

r.get('/categories', wrap(async (_req, res) => {
  const [cats, counts] = await Promise.all([
    Category.find({ active: true }).sort({ order: 1, name: 1 }).lean(),
    Book.aggregate([{ $match: { published: true } }, { $group: { _id: '$category', n: { $sum: 1 } } }]),
  ]);
  const map = Object.fromEntries(counts.map((c) => [String(c._id), c.n]));
  res.json(cats.map((c) => ({
    id: c._id, name: c.name, slug: c.slug, description: c.description, parent: c.parent,
    imageUrl: c.imageKey ? `/api/categories/${c._id}/image` : '', bookCount: map[String(c._id)] || 0,
  })));
}));

r.get('/categories/:id/image', wrap(async (req, res) => {
  const c = isId(req.params.id) && await Category.findById(req.params.id);
  if (!c?.imageKey) throw new HttpError(404, 'Not found');
  const { stream, size } = await storage.get(c.imageKey);
  res.set({ 'Content-Type': 'image/jpeg', 'Content-Length': size, 'Cache-Control': 'public, max-age=3600' });
  stream.pipe(res);
}));

async function listFilter(q) {
  const f = { published: true };
  if (q.category) {
    const c = await Category.findOne(isId(q.category) ? { _id: q.category } : { slug: str(q.category, 100) });
    if (!c) return null;
    const kids = await Category.find({ parent: c._id }).select('_id');
    f.category = { $in: [c._id, ...kids.map((k) => k._id)] };
  }
  if (q.language) f.language = str(q.language, 40);
  if (q.access === 'free' || q.access === 'subscription') f.access = q.access;
  if (q.featured === 'true') f.featured = true;
  if (q.q) {
    const rx = new RegExp(escapeRegex(str(q.q, 100)), 'i');
    const cats = await Category.find({ name: rx }).select('_id');
    f.$or = [{ title: rx }, { author: rx }, { tags: rx }, { category: { $in: cats.map((c) => c._id) } }];
  }
  return f;
}

r.get('/books', wrap(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const limit = Math.min(48, Math.max(1, parseInt(req.query.limit) || 12));
  const f = await listFilter(req.query);
  if (!f) return res.json({ items: [], total: 0, page, pages: 0 });
  const sorts = { latest: { createdAt: -1 }, popular: { views: -1 }, title: { title: 1 } };
  const sort = sorts[req.query.sort] || sorts.latest;
  const [items, total] = await Promise.all([
    Book.find(f).sort(sort).skip((page - 1) * limit).limit(limit).populate(POP).select(SEL),
    Book.countDocuments(f),
  ]);
  res.json({ items: items.map(publicBook), total, page, pages: Math.ceil(total / limit) });
}));

r.get('/languages', wrap(async (_req, res) => {
  res.json(await Book.distinct('language', { published: true }));
}));

r.get('/books/home', wrap(async (_req, res) => {
  const base = { published: true };
  const [featured, popular, recent, sample, books, categories] = await Promise.all([
    Book.find({ ...base, featured: true }).sort({ updatedAt: -1 }).limit(8).populate(POP).select(SEL),
    Book.find(base).sort({ views: -1, createdAt: -1 }).limit(8).populate(POP).select(SEL),
    Book.find(base).sort({ createdAt: -1 }).limit(8).populate(POP).select(SEL),
    Book.aggregate([{ $match: base }, { $sample: { size: 8 } }, { $project: { _id: 1 } }]),
    Book.countDocuments(base), Category.countDocuments({ active: true }),
  ]);
  const recommended = await Book.find({ _id: { $in: sample.map((s) => s._id) } }).populate(POP).select(SEL);
  res.json({
    featured: featured.map(publicBook), popular: popular.map(publicBook),
    recent: recent.map(publicBook), recommended: recommended.map(publicBook), totals: { books, categories },
  });
}));

r.get('/books/:id', wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Book not found');
  const b = await Book.findOne({ _id: req.params.id, published: true }).populate(POP).select(SEL);
  if (!b) throw new HttpError(404, 'Book not found');
  const related = await Book.find({ _id: { $ne: b._id }, category: b.category._id, published: true }).limit(4).populate(POP).select(SEL);
  res.json({ ...publicBook(b), related: related.map(publicBook) });
}));

r.get('/books/:id/cover', wrap(async (req, res) => {
  const b = isId(req.params.id) && await Book.findById(req.params.id).select('coverKey published');
  if (!b?.coverKey || !b.published) throw new HttpError(404, 'Not found');
  const { stream, size } = await storage.get(b.coverKey);
  res.set({ 'Content-Type': 'image/jpeg', 'Content-Length': size, 'Cache-Control': 'public, max-age=86400' });
  stream.pipe(res);
}));

r.get('/plans', wrap(async (_req, res) => {
  const plans = await SubscriptionPlan.find({ active: true }).sort({ order: 1, price: 1 }).populate('allowedCategories', 'name');
  res.json(plans.map((p) => ({
    id: p._id, name: p.name, type: p.type, price: p.price, durationDays: p.durationDays,
    downloadLimit: p.downloadLimit, features: p.features, allowedCategories: p.allowedCategories.map((c) => c.name),
  })));
}));

r.post('/contact', rateLimit({ windowMs: 3600e3, limit: 8 }), wrap(async (req, res) => {
  const d = { name: str(req.body.name, 100), email: str(req.body.email, 150), subject: str(req.body.subject, 150), message: str(req.body.message, 3000) };
  if (!d.name || !/^\S+@\S+\.\S+$/.test(d.email) || d.message.length < 5) throw new HttpError(400, 'Please fill in name, a valid email and a message.');
  await ContactMessage.create(d);
  res.json({ ok: true });
}));

// ---- Secure reading: authorise, then hand out a short-lived stream token (never a file URL) ----
r.post('/books/:id/read-session', identify, wrap(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Book not found');
  const book = await Book.findById(req.params.id);
  if (!book || (!book.published && !req.admin)) throw new HttpError(404, 'Book not found');
  let watermark; let uid = null; let last = null;
  if (req.admin) watermark = `ADMIN ${req.admin.email}`;
  else if (req.user) {
    uid = req.user._id;
    if (book.access === 'subscription') {
      const sub = await getActiveSub(uid);
      if (!sub) throw new HttpError(402, 'An active subscription is required to read this book.', 'SUBSCRIPTION_REQUIRED');
      if (!(await categoryAllowed(sub, book))) throw new HttpError(403, 'Your plan does not include this category.', 'CATEGORY_NOT_ALLOWED');
    }
    watermark = `${req.user.email} • ID ${String(uid).slice(-6).toUpperCase()}`;
    last = await ReadingHistory.findOne({ user: uid, book: book._id });
  } else {
    if (book.access === 'subscription') throw new HttpError(402, 'This is a subscription book. Please subscribe to read it.', 'SUBSCRIPTION_REQUIRED');
    watermark = `Guest ${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }
  watermark += ` • ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`;
  if (!req.admin) Book.updateOne({ _id: book._id }, { $inc: { views: 1 } }).exec();
  const token = sign({ bid: String(book._id), uid: uid && String(uid) }, 'stream', '3m');
  res.json({
    streamUrl: `/api/stream/${token}`, format: book.format, title: book.title, pages: book.pages,
    watermark, progress: last ? { page: last.lastPage, percent: last.progress, cfi: last.cfi } : null,
  });
}));

r.get('/stream/:token', wrap(async (req, res) => {
  let p;
  try { p = verify(req.params.token, 'stream'); } catch { throw new HttpError(401, 'Link expired'); }
  if (p.uid) { const u = await User.findById(p.uid).select('blocked'); if (!u || u.blocked) throw new HttpError(403, 'Blocked'); }
  const book = await Book.findById(p.bid);
  if (!book) throw new HttpError(404, 'Not found');
  const { stream, size } = await storage.get(book.fileKey);
  res.set({
    'Content-Type': book.format === 'pdf' ? 'application/pdf' : 'application/epub+zip',
    'Content-Length': size, 'Content-Disposition': 'inline; filename="protected"',
    'Cache-Control': 'no-store, no-cache, must-revalidate', Pragma: 'no-cache',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex',
  });
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}));

export default r;
