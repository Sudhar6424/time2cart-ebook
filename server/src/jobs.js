import { Subscription } from './models/index.js';
import { notify } from './utils/helpers.js';

export async function runSubscriptionJobs() {
  const now = new Date();
  const expired = await Subscription.find({ status: 'active', expiryDate: { $lte: now } });
  for (const s of expired) {
    s.status = 'expired'; await s.save();
    await notify(s.user, 'subscription_expired', 'Subscription expired', `Your ${s.planName} subscription has expired. Renew to continue downloading.`, '/plans');
  }
  const soon = await Subscription.find({ status: 'active', expiryNotified: false, expiryDate: { $gt: now, $lte: new Date(now.getTime() + 3 * 86400000) } });
  for (const s of soon) {
    s.expiryNotified = true; await s.save();
    await notify(s.user, 'subscription_expiring', 'Subscription expiring soon', `Your ${s.planName} subscription expires on ${s.expiryDate.toLocaleDateString('en-IN')}.`, '/plans');
  }
}
export const startJobs = () => {
  runSubscriptionJobs().catch(console.error);
  setInterval(() => runSubscriptionJobs().catch(console.error), 3600e3).unref();
};
