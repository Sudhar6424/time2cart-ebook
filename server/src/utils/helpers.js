import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { Subscription, Category, Notification } from '../models/index.js';

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const newAccessToken = () => crypto.randomBytes(32).toString('hex');
export const accessLink = (token) => `${config.clientUrl}/access/${token}`;
export const userCode = (id) => 'T2C-' + String(id).slice(-6).toUpperCase();
export const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
export const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'category';

export const sign = (payload, aud, expiresIn) => jwt.sign(payload, config.jwtSecret, { audience: aud, expiresIn, issuer: 'time2cart' });
export const verify = (token, aud) => jwt.verify(token, config.jwtSecret, { audience: aud, issuer: 'time2cart' });

export const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export class HttpError extends Error {
  constructor(status, message, code) { super(message); this.status = status; this.code = code; }
}

export async function getActiveSub(userId) {
  return Subscription.findOne({ user: userId, status: 'active', expiryDate: { $gt: new Date() } }).sort({ expiryDate: -1 });
}

export async function categoryAllowed(sub, book) {
  if (!sub.allowedCategories?.length) return true;
  const ids = sub.allowedCategories.map(String);
  const children = await Category.find({ parent: { $in: sub.allowedCategories } }).select('_id');
  ids.push(...children.map((c) => String(c._id)));
  return ids.includes(String(book.category));
}

export const notify = (user, type, title, message = '', link = '') =>
  Notification.create({ user, type, title, message, link }).catch(() => {});

export const publicBook = (b) => {
  const o = b.toObject ? b.toObject() : b;
  const cat = o.category && o.category._id ? { id: o.category._id, name: o.category.name, slug: o.category.slug } : o.category;
  return {
    id: o._id, title: o.title, author: o.author, description: o.description, category: cat,
    language: o.language, publisher: o.publisher, publishedDate: o.publishedDate, isbn: o.isbn,
    tags: o.tags, access: o.access, featured: o.featured, published: o.published, format: o.format,
    pages: o.pages, views: o.views, createdAt: o.createdAt,
    coverUrl: o.coverKey ? `/api/books/${o._id}/cover?v=${new Date(o.updatedAt).getTime()}` : '',
  };
};
