import bcrypt from 'bcryptjs';
import { config } from './config.js';
import { Admin, Category, SubscriptionPlan } from './models/index.js';
import { slugify } from './utils/helpers.js';

const CATS = ['Samy Padalgal', 'Mahabharatham', 'Ramayanam', 'Bhagavad Gita', 'Spiritual Books', 'Religious Books', 'Tamil Literature', 'English Literature', 'Educational Books', 'Novels', 'Stories', 'History Books', 'Motivational Books', 'Children Books', 'Science and Technology', 'Other Books'];
const PLANS = [
  { name: 'Monthly', type: 'monthly', price: 99, durationDays: 30, downloadLimit: 5, features: ['5 downloads per plan', 'All free & premium books', 'Online reading on any device'] },
  { name: 'Quarterly', type: 'quarterly', price: 249, durationDays: 90, downloadLimit: 20, features: ['20 downloads per plan', 'All free & premium books', 'Priority new-book alerts'] },
  { name: 'Half-Yearly', type: 'halfyearly', price: 449, durationDays: 180, downloadLimit: 50, features: ['50 downloads per plan', 'All free & premium books', 'Priority new-book alerts'] },
  { name: 'Yearly', type: 'yearly', price: 799, durationDays: 365, downloadLimit: 0, features: ['Unlimited downloads', 'All free & premium books', 'Priority support'] },
];

export async function seed() {
  if (!(await Admin.countDocuments())) {
    await Admin.create({ name: config.admin.name, email: config.admin.email, passwordHash: await bcrypt.hash(config.admin.password, 12) });
    console.log(`Created admin ${config.admin.email}`);
  }
  if (!(await Category.countDocuments())) await Category.insertMany(CATS.map((name, i) => ({ name, slug: slugify(name), order: i })));
  if (!(await SubscriptionPlan.countDocuments())) await SubscriptionPlan.insertMany(PLANS.map((p, i) => ({ ...p, order: i })));
}
