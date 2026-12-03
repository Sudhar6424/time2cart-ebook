import mongoose from 'mongoose';
const { Schema } = mongoose;
const oid = (ref, extra = {}) => ({ type: Schema.Types.ObjectId, ref, ...extra });

export const Admin = mongoose.model('Admin', new Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  lastLoginAt: Date,
}, { timestamps: true }));

export const User = mongoose.model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^\S+@\S+\.\S+$/ },
  phone: { type: String, trim: true, maxlength: 20, default: '' },
  accessTokenHash: { type: String, index: true, sparse: true },
  blocked: { type: Boolean, default: false },
  source: { type: String, enum: ['admin', 'checkout'], default: 'admin' },
  lastSeenAt: Date,
}, { timestamps: true }));

export const Category = mongoose.model('Category', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  slug: { type: String, required: true, unique: true },
  description: { type: String, default: '', maxlength: 300 },
  imageKey: { type: String, default: '' },
  parent: oid('Category', { default: null }),
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
}, { timestamps: true }));

export const Book = mongoose.model('Book', new Schema({
  title: { type: String, required: true, trim: true, maxlength: 200, index: true },
  author: { type: String, required: true, trim: true, maxlength: 120, index: true },
  description: { type: String, default: '', maxlength: 5000 },
  category: oid('Category', { required: true, index: true }),
  language: { type: String, default: 'English', trim: true },
  publisher: { type: String, default: '', trim: true },
  publishedDate: Date,
  isbn: { type: String, default: '', trim: true },
  tags: [{ type: String, trim: true, lowercase: true }],
  access: { type: String, enum: ['free', 'subscription'], default: 'free' },
  featured: { type: Boolean, default: false },
  published: { type: Boolean, default: false, index: true },
  format: { type: String, enum: ['pdf', 'epub'], required: true },
  pages: { type: Number, default: 0 },
  fileKey: { type: String, required: true },
  fileSize: { type: Number, default: 0 },
  coverKey: { type: String, default: '' },
  views: { type: Number, default: 0 },
  downloads: { type: Number, default: 0 },
}, { timestamps: true }));

export const SubscriptionPlan = mongoose.model('SubscriptionPlan', new Schema({
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: ['monthly', 'quarterly', 'halfyearly', 'yearly', 'custom'], default: 'custom' },
  price: { type: Number, required: true, min: 0 },
  durationDays: { type: Number, required: true, min: 1 },
  downloadLimit: { type: Number, default: 0, min: 0 }, // 0 = unlimited
  allowedCategories: [oid('Category')], // empty = all
  features: [String],
  active: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
}, { timestamps: true }));

export const Subscription = mongoose.model('Subscription', new Schema({
  user: oid('User', { required: true, index: true }),
  plan: oid('SubscriptionPlan'),
  planName: String,
  planType: String,
  amount: { type: Number, default: 0 },
  startDate: { type: Date, required: true },
  expiryDate: { type: Date, required: true, index: true },
  status: { type: String, enum: ['active', 'expired', 'deactivated'], default: 'active', index: true },
  downloadLimit: { type: Number, default: 0 },
  downloadsUsed: { type: Number, default: 0 },
  allowedCategories: [oid('Category')],
  payment: oid('Payment'),
  source: { type: String, enum: ['payment', 'admin'], default: 'payment' },
  expiryNotified: { type: Boolean, default: false },
}, { timestamps: true }));

export const Payment = mongoose.model('Payment', new Schema({
  user: oid('User', { required: true, index: true }),
  plan: oid('SubscriptionPlan'),
  planName: String,
  amount: { type: Number, required: true },
  currency: { type: String, default: 'INR' },
  orderId: { type: String, required: true, unique: true },
  paymentId: { type: String, default: '' },
  signature: { type: String, default: '' },
  method: { type: String, default: '' },
  status: { type: String, enum: ['created', 'success', 'failed'], default: 'created', index: true },
  failureReason: { type: String, default: '' },
  invoiceNo: { type: String, default: '' },
  linkIssued: { type: Boolean, default: false },
  mock: { type: Boolean, default: false },
}, { timestamps: true }));

const rh = new Schema({
  user: oid('User', { required: true }),
  book: oid('Book', { required: true }),
  lastPage: { type: Number, default: 1 },
  progress: { type: Number, default: 0, min: 0, max: 100 },
  cfi: { type: String, default: '' },
}, { timestamps: true });
rh.index({ user: 1, book: 1 }, { unique: true });
export const ReadingHistory = mongoose.model('ReadingHistory', rh);

export const Bookmark = mongoose.model('Bookmark', new Schema({
  user: oid('User', { required: true, index: true }),
  book: oid('Book', { required: true, index: true }),
  page: { type: Number, default: 1 },
  cfi: { type: String, default: '' },
  label: { type: String, default: '', maxlength: 120 },
}, { timestamps: true }));

export const DownloadHistory = mongoose.model('DownloadHistory', new Schema({
  user: oid('User', { required: true, index: true }),
  book: oid('Book', { required: true, index: true }),
  subscription: oid('Subscription'),
  planName: String,
  status: { type: String, enum: ['authorized', 'completed', 'revoked', 'denied'], default: 'authorized', index: true },
  verification: { type: String, enum: ['verified', 'failed'], default: 'verified' },
  reason: { type: String, default: '' },
  ip: String,
  completedAt: Date,
}, { timestamps: true }));

export const Notification = mongoose.model('Notification', new Schema({
  user: oid('User', { default: null, index: true }), // null = broadcast
  type: { type: String, enum: ['subscription_success', 'subscription_expiring', 'subscription_expired', 'payment_success', 'payment_failed', 'new_book', 'announcement'], required: true },
  title: { type: String, required: true },
  message: { type: String, default: '' },
  link: { type: String, default: '' },
  read: { type: Boolean, default: false },
  readBy: [oid('User')],
}, { timestamps: true }));

export const AdminActivityLog = mongoose.model('AdminActivityLog', new Schema({
  admin: oid('Admin'),
  adminEmail: String,
  action: { type: String, required: true },
  target: String,
  meta: Schema.Types.Mixed,
  ip: String,
}, { timestamps: true }));

export const ContactMessage = mongoose.model('ContactMessage', new Schema({
  name: { type: String, required: true, maxlength: 100 },
  email: { type: String, required: true, maxlength: 150 },
  subject: { type: String, default: '', maxlength: 150 },
  message: { type: String, required: true, maxlength: 3000 },
  handled: { type: Boolean, default: false },
}, { timestamps: true }));
