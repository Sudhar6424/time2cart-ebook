import { Router } from 'express';
import mongoose from 'mongoose';
import { Book, Subscription, Payment, ReadingHistory, Bookmark, DownloadHistory, Notification, User } from '../models/index.js';
import { requireUser } from '../middleware/auth.js';
import { wrap, HttpError, str, publicBook, sign, verify, getActiveSub, categoryAllowed, userCode, sha256 } from '../utils/helpers.js';
import { storage } from '../utils/storage.js';

const r = Router();
const isId = (id) => mongoose.isValidObjectId(id);
const brief = { path: 'book', select: 'title author category format pages access updatedAt coverKey', populate: { path: 'category', select: 'name slug' } };
const withBook = (rows) => rows.filter((x) => x.book).map((x) => ({ ...x, book: publicBook(x.book) }));

// Exchange an admin-issued / checkout access-link token for a session (no login form involved)
r.post('/access/exchange', wrap(async (req, res) => {
  const token = str(req.body.token, 200);
  if (!/^[a-f0-9]{64}$/.test(token)) throw new HttpError(400, 'Invalid access link');
  const user = await User.findOne({ accessTokenHash: sha256(token) });
  if (!user) throw new HttpError(401, 'This access link is invalid or has been replaced.');
  if (user.blocked) throw new HttpError(403, 'This account has been blocked.');
  user.lastSeenAt = new Date(); await user.save();
  res.json({ token: sign({ sub: String(user._id) }, 'user', '30d'), name: user.name });
}));

r.get('/download/:token', wrap(async (req, res) => {
  let p;
  try { p = verify(req.params.token, 'download'); } catch { throw new HttpError(401, 'Download link expired'); }
  const rec = await DownloadHistory.findById(p.jti);
  if (!rec) throw new HttpError(404, 'Not found');
  if (rec.status === 'revoked') throw new HttpError(403, 'Access to this download has been revoked.');
  if (rec.status !== 'authorized') throw new HttpError(403, 'This download link has already been used.');
  const user = await User.findById(rec.user);
  if (!user || user.blocked) throw new HttpError(403, 'Blocked');
  if (!(await getActiveSub(rec.user))) throw new HttpError(403, 'Subscription is no longer active.');
  const book = await Book.findById(rec.book);
  if (!book) throw new HttpError(404, 'Not found');
  const claimed = await DownloadHistory.findOneAndUpdate({ _id: rec._id, status: 'authorized' }, { status: 'completed', completedAt: new Date() });
  if (!claimed) throw new HttpError(403, 'This download link has already been used.');
  const { stream, size } = await storage.get(book.fileKey);
  const name = book.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 80) || 'book';
  res.set({
    'Content-Type': book.format === 'pdf' ? 'application/pdf' : 'application/epub+zip', 'Content-Length': size,
    'Content-Disposition': `attachment; filename="download.${book.format}"; filename*=UTF-8''${encodeURIComponent(name)}.${book.format}`,
    'Cache-Control': 'no-store',
  });
  stream.pipe(res);
}));

r.use(requireUser);

r.get('/me', wrap(async (req, res) => {
  const [sub, unread] = await Promise.all([
    getActiveSub(req.user._id),
    Notification.countDocuments({ $or: [{ user: req.user._id, read: false }, { user: null, readBy: { $ne: req.user._id } }] }),
  ]);
  res.json({ id: req.user._id, code: userCode(req.user._id), name: req.user.name, email: req.user.email, phone: req.user.phone, unread, subscription: sub });
}));

r.get('/overview', wrap(async (req, res) => {
  const u = req.user._id;
  const [sub, hist, bookmarks, downloads, continueReading, recentPayments] = await Promise.all([
    getActiveSub(u), ReadingHistory.countDocuments({ user: u }), Bookmark.countDocuments({ user: u }),
    DownloadHistory.countDocuments({ user: u, status: { $in: ['authorized', 'completed'] } }),
    ReadingHistory.find({ user: u }).sort({ updatedAt: -1 }).limit(4).populate(brief).lean(),
    Payment.find({ user: u }).sort({ createdAt: -1 }).limit(3).lean(),
  ]);
  res.json({ subscription: sub, counts: { history: hist, bookmarks, downloads }, continueReading: withBook(continueReading), recentPayments });
}));

r.get('/history', wrap(async (req, res) => {
  res.json(withBook(await ReadingHistory.find({ user: req.user._id }).sort({ updatedAt: -1 }).limit(200).populate(brief).lean()));
}));
r.put('/progress', wrap(async (req, res) => {
  const { bookId } = req.body;
  if (!isId(bookId)) throw new HttpError(400, 'Invalid book');
  const doc = await ReadingHistory.findOneAndUpdate({ user: req.user._id, book: bookId }, {
    lastPage: Math.max(1, parseInt(req.body.page) || 1),
    progress: Math.min(100, Math.max(0, Number(req.body.progress) || 0)),
    cfi: str(req.body.cfi, 600),
  }, { upsert: true, new: true, setDefaultsOnInsert: true });
  res.json(doc);
}));

r.get('/bookmarks', wrap(async (req, res) => {
  const f = { user: req.user._id };
  if (isId(req.query.bookId)) f.book = req.query.bookId;
  res.json(withBook(await Bookmark.find(f).sort({ createdAt: -1 }).limit(300).populate(brief).lean()));
}));
r.post('/bookmarks', wrap(async (req, res) => {
  if (!isId(req.body.bookId) || !(await Book.exists({ _id: req.body.bookId }))) throw new HttpError(400, 'Invalid book');
  const b = await Bookmark.create({
    user: req.user._id, book: req.body.bookId, page: Math.max(1, parseInt(req.body.page) || 1),
    cfi: str(req.body.cfi, 600), label: str(req.body.label, 120),
  });
  res.status(201).json(b);
}));
r.delete('/bookmarks/:id', wrap(async (req, res) => {
  if (isId(req.params.id)) await Bookmark.deleteOne({ _id: req.params.id, user: req.user._id });
  res.json({ ok: true });
}));

r.get('/downloads', wrap(async (req, res) => {
  res.json(withBook(await DownloadHistory.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(200).populate(brief).lean()));
}));
r.post('/downloads', wrap(async (req, res) => {
  const { bookId } = req.body;
  if (!isId(bookId)) throw new HttpError(400, 'Invalid book');
  const book = await Book.findOne({ _id: bookId, published: true });
  if (!book) throw new HttpError(404, 'Book not found');
  const sub = await getActiveSub(req.user._id);
  const deny = async (reason, code) => {
    await DownloadHistory.create({ user: req.user._id, book: book._id, subscription: sub?._id, planName: sub?.planName, status: 'denied', verification: 'failed', reason, ip: req.ip });
    throw new HttpError(403, reason, code);
  };
  if (!sub) await deny('An active subscription is required to download books.', 'SUBSCRIPTION_REQUIRED');
  if (!(await categoryAllowed(sub, book))) await deny('Your plan does not include this category.', 'CATEGORY_NOT_ALLOWED');
  const slot = await Subscription.findOneAndUpdate(
    { _id: sub._id, ...(sub.downloadLimit > 0 ? { downloadsUsed: { $lt: sub.downloadLimit } } : {}) },
    { $inc: { downloadsUsed: 1 } });
  if (!slot) await deny('Your download limit for this plan has been reached.', 'LIMIT_REACHED');
  const rec = await DownloadHistory.create({ user: req.user._id, book: book._id, subscription: sub._id, planName: sub.planName, status: 'authorized', verification: 'verified', ip: req.ip });
  Book.updateOne({ _id: book._id }, { $inc: { downloads: 1 } }).exec();
  res.json({ url: `/api/library/download/${sign({ jti: String(rec._id) }, 'download', '2m')}` });
}));

r.get('/subscription', wrap(async (req, res) => {
  const [active, history] = await Promise.all([
    getActiveSub(req.user._id), Subscription.find({ user: req.user._id }).sort({ startDate: -1 }).lean(),
  ]);
  res.json({ active, history });
}));
r.get('/payments', wrap(async (req, res) => {
  res.json(await Payment.find({ user: req.user._id }).sort({ createdAt: -1 }).lean());
}));
r.get('/payments/:id/invoice', wrap(async (req, res) => {
  const p = isId(req.params.id) && await Payment.findOne({ _id: req.params.id, user: req.user._id, status: 'success' }).lean();
  if (!p) throw new HttpError(404, 'Invoice not available');
  const sub = await Subscription.findOne({ payment: p._id }).lean();
  res.json({ payment: p, subscription: sub, customer: { name: req.user.name, email: req.user.email, phone: req.user.phone, code: userCode(req.user._id) } });
}));

const mine = (u) => ({ $or: [{ user: u }, { user: null }] });
r.get('/notifications', wrap(async (req, res) => {
  const rows = await Notification.find(mine(req.user._id)).sort({ createdAt: -1 }).limit(100).lean();
  res.json(rows.map((n) => ({ ...n, read: n.user ? n.read : (n.readBy || []).some((x) => String(x) === String(req.user._id)) })));
}));
r.post('/notifications/read-all', wrap(async (req, res) => {
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  await Notification.updateMany({ user: null }, { $addToSet: { readBy: req.user._id } });
  res.json({ ok: true });
}));
r.post('/notifications/:id/read', wrap(async (req, res) => {
  if (isId(req.params.id)) {
    await Notification.updateOne({ _id: req.params.id, user: req.user._id }, { read: true });
    await Notification.updateOne({ _id: req.params.id, user: null }, { $addToSet: { readBy: req.user._id } });
  }
  res.json({ ok: true });
}));

export default r;
