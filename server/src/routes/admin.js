import { Router } from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { config } from '../config.js';
import * as M from '../models/index.js';
import { requireAdmin } from '../middleware/auth.js';
import { wrap, HttpError, str, slugify, sign, publicBook, userCode, newAccessToken, sha256, accessLink, escapeRegex, notify } from '../utils/helpers.js';
import { storage } from '../utils/storage.js';

const { Admin, User, Category, Book, SubscriptionPlan, Subscription, Payment, DownloadHistory, Notification, AdminActivityLog, ContactMessage, ReadingHistory, Bookmark } = M;
const r = Router();
const isId = (id) => mongoose.isValidObjectId(id);
const paging = (req, d = 20) => ({ page: Math.max(1, parseInt(req.query.page) || 1), limit: Math.min(100, parseInt(req.query.limit) || d) });
const log = (req, action, target, meta) => AdminActivityLog.create({ admin: req.admin._id, adminEmail: req.admin.email, action, target, meta, ip: req.ip }).catch(() => {});
const paged = (items, total, p, limit) => ({ items, total, page: p, pages: Math.ceil(total / limit) });

// ---------- uploads with magic-byte validation ----------
const upload = multer({ dest: os.tmpdir(), limits: { fileSize: config.maxUploadBytes, files: 2 } });
const head = async (p, n = 100) => { const fh = await fs.promises.open(p, 'r'); const b = Buffer.alloc(n); await fh.read(b, 0, n, 0); await fh.close(); return b; };
async function sniff(p) {
  const b = await head(p);
  if (b.slice(0, 5).toString() === '%PDF-') return { kind: 'book', ext: 'pdf', mime: 'application/pdf' };
  if (b.slice(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4])) && b.toString('latin1').includes('application/epub+zip')) return { kind: 'book', ext: 'epub', mime: 'application/epub+zip' };
  if (b[0] === 0xff && b[1] === 0xd8) return { kind: 'image', ext: 'jpg', mime: 'image/jpeg' };
  if (b.slice(1, 4).toString() === 'PNG') return { kind: 'image', ext: 'png', mime: 'image/png' };
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return { kind: 'image', ext: 'webp', mime: 'image/webp' };
  return null;
}
async function store(file, kind, prefix) {
  const t = await sniff(file.path);
  if (!t || t.kind !== kind) throw new HttpError(400, kind === 'book' ? 'Only valid PDF or EPUB files are allowed.' : 'Cover/category images must be JPG, PNG or WebP.');
  if (kind === 'image' && file.size > 5 * 1024 * 1024) throw new HttpError(400, 'Images must be under 5 MB.');
  const key = `${prefix}/${crypto.randomUUID()}.${t.ext}`;
  await storage.put(key, file.path, t.mime);
  return { key, ...t, size: file.size };
}
const fields = (req, res, next) => upload.fields([{ name: 'file', maxCount: 1 }, { name: 'cover', maxCount: 1 }, { name: 'image', maxCount: 1 }])(req, res, (e) => {
  if (e) return next(new HttpError(400, e.code === 'LIMIT_FILE_SIZE' ? 'File is too large.' : e.message));
  res.on('finish', () => Object.values(req.files || {}).flat().forEach((f) => fs.promises.rm(f.path, { force: true })));
  next();
});

// ---------- auth ----------
const DUMMY = '$2a$12$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234';
r.post('/auth/login', rateLimit({ windowMs: 15 * 60e3, limit: 10, skipSuccessfulRequests: true, message: { message: 'Too many attempts. Try again later.' } }), wrap(async (req, res) => {
  const admin = await Admin.findOne({ email: str(req.body.email, 150).toLowerCase() });
  const ok = await bcrypt.compare(str(req.body.password, 200), admin?.passwordHash || DUMMY);
  if (!admin || !ok) throw new HttpError(401, 'Invalid email or password');
  admin.lastLoginAt = new Date(); await admin.save();
  await AdminActivityLog.create({ admin: admin._id, adminEmail: admin.email, action: 'admin.login', ip: req.ip });
  res.json({ token: sign({ sub: String(admin._id) }, 'admin', '12h'), admin: { id: admin._id, name: admin.name, email: admin.email } });
}));

r.use(requireAdmin);
r.get('/auth/me', (req, res) => res.json({ id: req.admin._id, name: req.admin.name, email: req.admin.email }));
r.post('/auth/password', wrap(async (req, res) => {
  const np = str(req.body.newPassword, 200);
  if (!(await bcrypt.compare(str(req.body.currentPassword, 200), req.admin.passwordHash))) throw new HttpError(400, 'Current password is incorrect');
  if (np.length < 10) throw new HttpError(400, 'New password must be at least 10 characters');
  req.admin.passwordHash = await bcrypt.hash(np, 12); await req.admin.save();
  await log(req, 'admin.password_change');
  res.json({ ok: true });
}));

// ---------- dashboard ----------
const activeNow = () => ({ status: 'active', expiryDate: { $gt: new Date() } });
r.get('/dashboard', wrap(async (_req, res) => {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const yearAgo = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const dayAgo = new Date(Date.now() - 13 * 86400000); dayAgo.setHours(0, 0, 0, 0);
  const sum = (m) => Payment.aggregate([{ $match: { status: 'success', ...m } }, { $group: { _id: null, t: { $sum: '$amount' } } }]).then((x) => x[0]?.t || 0);
  const [users, activeUsers, everSub, books, pubBooks, categories, dl, revenue, monthly, recent, series, dls, byCat, byPlan] = await Promise.all([
    User.countDocuments(), Subscription.distinct('user', activeNow()), Subscription.distinct('user'),
    Book.countDocuments(), Book.countDocuments({ published: true }), Category.countDocuments(), DownloadHistory.countDocuments(),
    sum({}), sum({ createdAt: { $gte: monthStart } }),
    Payment.find().sort({ createdAt: -1 }).limit(8).populate('user', 'name email').lean(),
    Payment.aggregate([{ $match: { status: 'success', createdAt: { $gte: yearAgo } } }, { $group: { _id: { y: { $year: '$createdAt' }, m: { $month: '$createdAt' } }, revenue: { $sum: '$amount' } } }]),
    DownloadHistory.aggregate([{ $match: { createdAt: { $gte: dayAgo } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } }]),
    Book.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }, { $lookup: { from: 'categories', localField: '_id', foreignField: '_id', as: 'c' } }, { $project: { name: { $arrayElemAt: ['$c.name', 0] }, n: 1 } }, { $sort: { n: -1 } }, { $limit: 8 }]),
    Subscription.aggregate([{ $group: { _id: '$planName', n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
  ]);
  const revenueSeries = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const f = series.find((s) => s._id.y === d.getFullYear() && s._id.m === d.getMonth() + 1);
    revenueSeries.push({ label: d.toLocaleString('en', { month: 'short' }), revenue: f?.revenue || 0 });
  }
  const downloadSeries = [];
  for (let i = 13; i >= 0; i--) {
    const k = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    downloadSeries.push({ label: k.slice(5), downloads: dls.find((x) => x._id === k)?.n || 0 });
  }
  const activeSet = new Set(activeUsers.map(String));
  res.json({
    totals: { users, activeSubscribers: activeUsers.length, expiredSubscribers: everSub.filter((u) => !activeSet.has(String(u))).length, books, publishedBooks: pubBooks, categories, downloadRequests: dl, revenue, monthlyRevenue: monthly },
    recentPayments: recent, revenueSeries, downloadSeries,
    booksByCategory: byCat.map((c) => ({ name: c.name || 'Unknown', value: c.n })),
    subsByPlan: byPlan.map((p) => ({ name: p._id || 'Manual', value: p.n })),
  });
}));

// ---------- categories ----------
const catPayload = (b) => ({ name: str(b.name, 80), description: str(b.description, 300), parent: isId(b.parent) ? b.parent : null, active: b.active !== 'false' && b.active !== false, order: parseInt(b.order) || 0 });
const catOut = (c, n = 0) => ({ ...c, imageUrl: c.imageKey ? `/api/categories/${c._id}/image` : '', bookCount: n });
r.get('/categories', wrap(async (_req, res) => {
  const [cats, counts] = await Promise.all([Category.find().sort({ order: 1, name: 1 }).lean(), Book.aggregate([{ $group: { _id: '$category', n: { $sum: 1 } } }])]);
  res.json(cats.map((c) => catOut(c, counts.find((x) => String(x._id) === String(c._id))?.n || 0)));
}));
r.post('/categories', fields, wrap(async (req, res) => {
  const d = catPayload(req.body);
  if (!d.name) throw new HttpError(400, 'Name is required');
  d.slug = slugify(d.name);
  if (await Category.exists({ slug: d.slug })) throw new HttpError(409, 'A category with this name already exists');
  if (req.files?.image?.[0]) d.imageKey = (await store(req.files.image[0], 'image', 'categories')).key;
  const c = await Category.create(d); await log(req, 'category.create', d.name);
  res.status(201).json(catOut(c.toObject()));
}));
r.put('/categories/:id', fields, wrap(async (req, res) => {
  const c = isId(req.params.id) && await Category.findById(req.params.id);
  if (!c) throw new HttpError(404, 'Not found');
  const d = catPayload(req.body);
  if (!d.name) throw new HttpError(400, 'Name is required');
  if (String(d.parent) === String(c._id)) d.parent = null;
  const slug = slugify(d.name);
  if (slug !== c.slug && await Category.exists({ slug })) throw new HttpError(409, 'A category with this name already exists');
  Object.assign(c, d, { slug });
  if (req.files?.image?.[0]) { const old = c.imageKey; c.imageKey = (await store(req.files.image[0], 'image', 'categories')).key; if (old) storage.remove(old).catch(() => {}); }
  await c.save(); await log(req, 'category.update', c.name);
  res.json(catOut(c.toObject()));
}));
r.delete('/categories/:id', wrap(async (req, res) => {
  const c = isId(req.params.id) && await Category.findById(req.params.id);
  if (!c) throw new HttpError(404, 'Not found');
  const [books, kids] = await Promise.all([Book.countDocuments({ category: c._id }), Category.countDocuments({ parent: c._id })]);
  if (books || kids) throw new HttpError(409, `Cannot delete: ${books} book(s) and ${kids} subcategor${kids === 1 ? 'y' : 'ies'} use this category. Move them first or deactivate it.`);
  if (c.imageKey) storage.remove(c.imageKey).catch(() => {});
  await c.deleteOne(); await log(req, 'category.delete', c.name);
  res.json({ ok: true });
}));

// ---------- books ----------
const bookPayload = (b) => ({
  title: str(b.title, 200), author: str(b.author, 120), description: str(b.description, 5000), category: b.category,
  language: str(b.language, 40) || 'English', publisher: str(b.publisher, 120), isbn: str(b.isbn, 30),
  publishedDate: b.publishedDate ? new Date(b.publishedDate) : undefined,
  tags: str(b.tags, 500).split(',').map((t) => t.trim().toLowerCase()).filter(Boolean).slice(0, 20),
  access: b.access === 'subscription' ? 'subscription' : 'free', featured: b.featured === 'true' || b.featured === true,
});
const adminBook = (b) => ({ ...publicBook(b), fileSize: b.fileSize, downloads: b.downloads, categoryId: b.category?._id || b.category });
const announceBook = (b) => notify(null, 'new_book', 'New book added', `“${b.title}” by ${b.author} is now available.`, `/books/${b._id}`);
r.get('/books', wrap(async (req, res) => {
  const { page: p, limit } = paging(req);
  const f = {};
  if (req.query.q) { const rx = new RegExp(escapeRegex(str(req.query.q, 100)), 'i'); f.$or = [{ title: rx }, { author: rx }, { tags: rx }]; }
  if (isId(req.query.category)) f.category = req.query.category;
  if (req.query.status === 'published') f.published = true;
  if (req.query.status === 'draft') f.published = false;
  const [items, total] = await Promise.all([Book.find(f).sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).populate('category', 'name slug'), Book.countDocuments(f)]);
  res.json(paged(items.map(adminBook), total, p, limit));
}));
r.post('/books', fields, wrap(async (req, res) => {
  const d = bookPayload(req.body);
  if (!d.title || !d.author || !isId(d.category) || !(await Category.exists({ _id: d.category }))) throw new HttpError(400, 'Title, author and a valid category are required');
  const f = req.files?.file?.[0];
  if (!f) throw new HttpError(400, 'Please upload a PDF or EPUB file');
  const doc = await store(f, 'book', 'books');
  let coverKey = '';
  try { if (req.files?.cover?.[0]) coverKey = (await store(req.files.cover[0], 'image', 'covers')).key; } catch (e) { await storage.remove(doc.key); throw e; }
  const book = await Book.create({ ...d, format: doc.ext, fileKey: doc.key, fileSize: doc.size, coverKey, pages: Math.max(0, parseInt(req.body.pages) || 0), published: req.body.published === 'true' });
  if (book.published) await announceBook(book);
  await log(req, 'book.create', book.title);
  res.status(201).json(adminBook(await book.populate('category', 'name slug')));
}));
r.put('/books/:id', fields, wrap(async (req, res) => {
  const b = isId(req.params.id) && await Book.findById(req.params.id);
  if (!b) throw new HttpError(404, 'Not found');
  const d = bookPayload(req.body);
  if (!d.title || !d.author || !isId(d.category)) throw new HttpError(400, 'Title, author and category are required');
  Object.assign(b, d);
  const old = [];
  if (req.files?.file?.[0]) { const doc = await store(req.files.file[0], 'book', 'books'); old.push(b.fileKey); Object.assign(b, { format: doc.ext, fileKey: doc.key, fileSize: doc.size, pages: parseInt(req.body.pages) || 0 }); }
  else if (req.body.pages) b.pages = parseInt(req.body.pages) || b.pages;
  if (req.files?.cover?.[0]) { if (b.coverKey) old.push(b.coverKey); b.coverKey = (await store(req.files.cover[0], 'image', 'covers')).key; }
  const wasPub = b.published;
  if (req.body.published !== undefined) b.published = req.body.published === 'true';
  await b.save();
  old.forEach((k) => storage.remove(k).catch(() => {}));
  if (!wasPub && b.published) await announceBook(b);
  await log(req, 'book.update', b.title);
  res.json(adminBook(await b.populate('category', 'name slug')));
}));
r.patch('/books/:id', wrap(async (req, res) => {
  const b = isId(req.params.id) && await Book.findById(req.params.id);
  if (!b) throw new HttpError(404, 'Not found');
  const wasPub = b.published;
  if (typeof req.body.published === 'boolean') b.published = req.body.published;
  if (typeof req.body.featured === 'boolean') b.featured = req.body.featured;
  await b.save();
  if (!wasPub && b.published) await announceBook(b);
  await log(req, 'book.toggle', b.title, req.body);
  res.json({ ok: true });
}));
r.delete('/books/:id', wrap(async (req, res) => {
  const b = isId(req.params.id) && await Book.findById(req.params.id);
  if (!b) throw new HttpError(404, 'Not found');
  await Promise.all([storage.remove(b.fileKey).catch(() => {}), b.coverKey && storage.remove(b.coverKey).catch(() => {}),
    Bookmark.deleteMany({ book: b._id }), ReadingHistory.deleteMany({ book: b._id })]);
  await b.deleteOne(); await log(req, 'book.delete', b.title);
  res.json({ ok: true });
}));

// ---------- plans ----------
const planPayload = (b) => ({
  name: str(b.name, 80), type: ['monthly', 'quarterly', 'halfyearly', 'yearly', 'custom'].includes(b.type) ? b.type : 'custom',
  price: Math.max(0, Number(b.price) || 0), durationDays: Math.max(1, parseInt(b.durationDays) || 30), downloadLimit: Math.max(0, parseInt(b.downloadLimit) || 0),
  allowedCategories: (Array.isArray(b.allowedCategories) ? b.allowedCategories : []).filter(isId),
  features: (Array.isArray(b.features) ? b.features : []).map((f) => str(f, 120)).filter(Boolean).slice(0, 12), active: b.active !== false, order: parseInt(b.order) || 0,
});
r.get('/plans', wrap(async (_req, res) => res.json(await SubscriptionPlan.find().sort({ order: 1, price: 1 }).lean())));
r.post('/plans', wrap(async (req, res) => {
  const d = planPayload(req.body); if (!d.name) throw new HttpError(400, 'Plan name is required');
  const p = await SubscriptionPlan.create(d); await log(req, 'plan.create', d.name); res.status(201).json(p);
}));
r.put('/plans/:id', wrap(async (req, res) => {
  const d = planPayload(req.body); if (!d.name) throw new HttpError(400, 'Plan name is required');
  const p = isId(req.params.id) && await SubscriptionPlan.findByIdAndUpdate(req.params.id, d, { new: true });
  if (!p) throw new HttpError(404, 'Not found'); await log(req, 'plan.update', d.name); res.json(p);
}));
r.delete('/plans/:id', wrap(async (req, res) => {
  const p = isId(req.params.id) && await SubscriptionPlan.findById(req.params.id);
  if (!p) throw new HttpError(404, 'Not found');
  if (await Subscription.exists({ plan: p._id })) { p.active = false; await p.save(); await log(req, 'plan.deactivate', p.name); return res.json({ ok: true, deactivated: true }); }
  await p.deleteOne(); await log(req, 'plan.delete', p.name); res.json({ ok: true });
}));

// ---------- users & subscriptions ----------
async function userRows(users) {
  const ids = users.map((u) => u._id);
  const [subs, pays, dls] = await Promise.all([
    Subscription.find({ user: { $in: ids } }).sort({ startDate: -1 }).lean(),
    Payment.aggregate([{ $match: { user: { $in: ids } } }, { $group: { _id: { u: '$user', s: '$status' }, n: { $sum: 1 } } }]),
    DownloadHistory.aggregate([{ $match: { user: { $in: ids }, status: { $in: ['authorized', 'completed'] } } }, { $group: { _id: '$user', n: { $sum: 1 } } }]),
  ]);
  const now = new Date();
  return users.map((u) => {
    const mine = subs.filter((s) => String(s.user) === String(u._id));
    const act = mine.find((s) => s.status === 'active' && s.expiryDate > now);
    const s = act || mine[0];
    const status = !s ? 'free' : act ? 'active' : s.status === 'deactivated' ? 'deactivated' : 'expired';
    const pc = (k) => pays.find((p) => String(p._id.u) === String(u._id) && p._id.s === k)?.n || 0;
    return {
      id: u._id, code: userCode(u._id), name: u.name, email: u.email, phone: u.phone, blocked: u.blocked, createdAt: u.createdAt,
      plan: s?.planName || '—', planType: s?.planType || '', amount: s?.amount || 0, startDate: s?.startDate, expiryDate: s?.expiryDate, subscriptionId: s?._id,
      status, downloadCount: dls.find((d) => String(d._id) === String(u._id))?.n || 0, paymentsSuccess: pc('success'), paymentsFailed: pc('failed'),
    };
  });
}
const userFilters = {
  active: (x) => x.status === 'active', expired: (x) => x.status === 'expired' || x.status === 'deactivated', free: (x) => x.status === 'free',
  monthly: (x) => x.planType === 'monthly', quarterly: (x) => x.planType === 'quarterly', yearly: (x) => x.planType === 'yearly',
  success: (x) => x.paymentsSuccess > 0, failed: (x) => x.paymentsFailed > 0,
};
r.get('/users', wrap(async (req, res) => {
  const { page: p, limit } = paging(req);
  const f = {};
  if (req.query.q) { const rx = new RegExp(escapeRegex(str(req.query.q, 100)), 'i'); f.$or = [{ name: rx }, { email: rx }, { phone: rx }]; }
  let rows = await userRows(await User.find(f).sort({ createdAt: -1 }).limit(5000));
  if (userFilters[req.query.filter]) rows = rows.filter(userFilters[req.query.filter]);
  res.json(paged(rows.slice((p - 1) * limit, p * limit), rows.length, p, limit));
}));
r.post('/users', wrap(async (req, res) => {
  const name = str(req.body.name, 100), email = str(req.body.email, 150).toLowerCase();
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Valid name and email are required');
  if (await User.exists({ email })) throw new HttpError(409, 'A user with this email already exists');
  const raw = newAccessToken();
  const u = await User.create({ name, email, phone: str(req.body.phone, 20), accessTokenHash: sha256(raw), source: 'admin' });
  await log(req, 'user.create', email);
  res.status(201).json({ id: u._id, accessLink: accessLink(raw) });
}));
r.post('/users/:id/access-link', wrap(async (req, res) => {
  const u = isId(req.params.id) && await User.findById(req.params.id);
  if (!u) throw new HttpError(404, 'Not found');
  const raw = newAccessToken(); u.accessTokenHash = sha256(raw); await u.save();
  await log(req, 'user.access_link', u.email);
  res.json({ accessLink: accessLink(raw) });
}));
r.get('/users/:id', wrap(async (req, res) => {
  const u = isId(req.params.id) && await User.findById(req.params.id);
  if (!u) throw new HttpError(404, 'Not found');
  const [[row], subscriptions, payments, downloads, readingCount] = await Promise.all([
    userRows([u]), Subscription.find({ user: u._id }).sort({ startDate: -1 }).lean(), Payment.find({ user: u._id }).sort({ createdAt: -1 }).lean(),
    DownloadHistory.find({ user: u._id }).sort({ createdAt: -1 }).limit(100).populate('book', 'title').lean(), ReadingHistory.countDocuments({ user: u._id }),
  ]);
  res.json({ user: row, subscriptions, payments, downloads, readingCount });
}));
r.patch('/users/:id/block', wrap(async (req, res) => {
  const u = isId(req.params.id) && await User.findByIdAndUpdate(req.params.id, { blocked: !!req.body.blocked });
  if (!u) throw new HttpError(404, 'Not found');
  await log(req, req.body.blocked ? 'user.block' : 'user.unblock', u.email); res.json({ ok: true });
}));
r.post('/users/:id/subscription', wrap(async (req, res) => {
  const u = isId(req.params.id) && await User.findById(req.params.id);
  const plan = isId(req.body.planId) && await SubscriptionPlan.findById(req.body.planId);
  if (!u || !plan) throw new HttpError(404, 'User or plan not found');
  const days = Math.max(1, parseInt(req.body.days) || plan.durationDays);
  const start = new Date();
  const s = await Subscription.create({ user: u._id, plan: plan._id, planName: plan.name, planType: plan.type, amount: 0, startDate: start, expiryDate: new Date(start.getTime() + days * 86400000), downloadLimit: plan.downloadLimit, allowedCategories: plan.allowedCategories, source: 'admin' });
  await notify(u._id, 'subscription_success', 'Subscription activated', `${plan.name} has been activated on your account.`, '/library/subscription');
  await log(req, 'subscription.assign', u.email, { plan: plan.name, days }); res.status(201).json(s);
}));
const subAction = (name, fn) => r.post(`/subscriptions/:id/${name}`, wrap(async (req, res) => {
  const s = isId(req.params.id) && await Subscription.findById(req.params.id);
  if (!s) throw new HttpError(404, 'Not found');
  await fn(s, req); await s.save();
  const u = await User.findById(s.user).select('email'); await log(req, `subscription.${name}`, u?.email, req.body);
  res.json(s);
}));
subAction('deactivate', (s) => { s.status = 'deactivated'; });
subAction('activate', (s) => { if (s.expiryDate <= new Date()) throw new HttpError(400, 'Subscription has expired. Extend it to reactivate.'); s.status = 'active'; });
subAction('extend', async (s, req) => {
  const days = parseInt(req.body.days);
  if (!(days > 0 && days <= 3650)) throw new HttpError(400, 'Enter a valid number of days');
  const base = s.expiryDate > new Date() ? s.expiryDate : new Date();
  s.expiryDate = new Date(base.getTime() + days * 86400000); s.status = 'active'; s.expiryNotified = false;
  await notify(s.user, 'subscription_success', 'Subscription extended', `Your subscription was extended by ${days} days.`, '/library/subscription');
});

// ---------- payments / downloads ----------
r.get('/payments', wrap(async (req, res) => {
  const { page: p, limit } = paging(req);
  const f = ['success', 'failed', 'created'].includes(req.query.status) ? { status: req.query.status } : {};
  const [items, total] = await Promise.all([Payment.find(f).sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).populate('user', 'name email').lean(), Payment.countDocuments(f)]);
  res.json(paged(items, total, p, limit));
}));
r.get('/downloads', wrap(async (req, res) => {
  const { page: p, limit } = paging(req);
  const f = {};
  if (['authorized', 'completed', 'revoked', 'denied'].includes(req.query.status)) f.status = req.query.status;
  if (['verified', 'failed'].includes(req.query.verification)) f.verification = req.query.verification;
  if (req.query.q) {
    const rx = new RegExp(escapeRegex(str(req.query.q, 100)), 'i');
    const [us, bs] = await Promise.all([User.find({ $or: [{ name: rx }, { email: rx }] }).select('_id'), Book.find({ title: rx }).select('_id')]);
    f.$or = [{ user: { $in: us.map((x) => x._id) } }, { book: { $in: bs.map((x) => x._id) } }];
  }
  const [items, total] = await Promise.all([
    DownloadHistory.find(f).sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).populate('user', 'name email').populate({ path: 'book', select: 'title category', populate: { path: 'category', select: 'name' } }).lean(),
    DownloadHistory.countDocuments(f)]);
  res.json(paged(items, total, p, limit));
}));
r.post('/downloads/:id/revoke', wrap(async (req, res) => {
  const d = isId(req.params.id) && await DownloadHistory.findOneAndUpdate({ _id: req.params.id, status: { $in: ['authorized', 'completed'] } }, { status: 'revoked', reason: str(req.body.reason, 200) || 'Revoked by admin' });
  if (!d) throw new HttpError(404, 'Record not found or cannot be revoked');
  await log(req, 'download.revoke', String(d._id)); res.json({ ok: true });
}));

// ---------- notifications, messages, logs ----------
r.get('/notifications', wrap(async (_req, res) => res.json(await Notification.find({ user: null }).sort({ createdAt: -1 }).limit(50).lean())));
r.post('/notifications', wrap(async (req, res) => {
  const title = str(req.body.title, 120), message = str(req.body.message, 500);
  if (!title) throw new HttpError(400, 'Title is required');
  const n = await Notification.create({ user: null, type: 'announcement', title, message });
  await log(req, 'notification.send', title); res.status(201).json(n);
}));
r.get('/messages', wrap(async (_req, res) => res.json(await ContactMessage.find().sort({ createdAt: -1 }).limit(100).lean())));
r.patch('/messages/:id', wrap(async (req, res) => { if (isId(req.params.id)) await ContactMessage.updateOne({ _id: req.params.id }, { handled: !!req.body.handled }); res.json({ ok: true }); }));
r.get('/logs', wrap(async (req, res) => {
  const { page: p, limit } = paging(req, 30);
  const [items, total] = await Promise.all([AdminActivityLog.find().sort({ createdAt: -1 }).skip((p - 1) * limit).limit(limit).lean(), AdminActivityLog.countDocuments()]);
  res.json(paged(items, total, p, limit));
}));

export default r;
