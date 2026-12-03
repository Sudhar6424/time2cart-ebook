import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, ShieldCheck, XCircle } from 'lucide-react';
import { api, errMsg, money } from '../api.js';
import { Modal, useToast } from './ui.jsx';
import { useSession } from '../session.jsx';

function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve; s.onerror = () => reject(new Error('Could not load Razorpay'));
    document.body.appendChild(s);
  });
}

export default function Checkout({ plan, onClose }) {
  const { me, setToken, refresh } = useSession();
  const toast = useToast();
  const [form, setForm] = useState({ name: '', email: '', phone: '' });
  const [step, setStep] = useState('form'); // form | mock | success | failed
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { if (me) setForm({ name: me.name, email: me.email, phone: me.phone || '' }); }, [me]);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const success = async (data) => {
    setResult(data); setStep('success');
    if (data.accessToken) setToken(data.accessToken); else refresh();
  };
  const fail = async (reason) => {
    if (order) api.post('/payments/failed', { orderId: order.orderId, reason }).catch(() => {});
    setStep('failed'); setError(reason);
  };

  const start = async (e) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const { data } = await api.post('/payments/order', { planId: plan.id, ...form });
      setOrder(data);
      if (data.mock) { setStep('mock'); return; }
      await loadRazorpay();
      const rz = new window.Razorpay({
        key: data.keyId, order_id: data.orderId, amount: data.amount, currency: data.currency, name: 'Time2Cart E-Book Library',
        description: `${data.planName} subscription`, prefill: data.prefill, theme: { color: '#0a1730' },
        handler: async (resp) => {
          try { success((await api.post('/payments/verify', resp)).data); }
          catch (er) { setStep('failed'); setError(errMsg(er)); }
        },
        modal: { ondismiss: () => { api.post('/payments/failed', { orderId: data.orderId, reason: 'Cancelled by user' }).catch(() => {}); } },
      });
      rz.on('payment.failed', (r) => fail(r.error?.description || 'Payment failed'));
      rz.open();
    } catch (er) { setError(errMsg(er)); } finally { setBusy(false); }
  };

  const mockPay = async (outcome) => {
    setBusy(true);
    try { success((await api.post('/payments/mock-pay', { orderId: order.orderId, outcome })).data); }
    catch (er) { setStep('failed'); setError(errMsg(er, 'Payment declined')); }
    finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={step === 'success' ? 'Subscription activated' : `Subscribe — ${plan.name}`}>
      {step === 'form' && (
        <form onSubmit={start} className="space-y-4">
          <div className="flex items-center justify-between rounded-xl bg-navy-900 p-4 text-white">
            <div><p className="text-xs uppercase tracking-widest text-gold-300">{plan.name} plan</p><p className="text-sm text-navy-200">{plan.durationDays} days access</p></div>
            <p className="font-serif text-2xl font-bold text-gold-400">{money(plan.price)}</p>
          </div>
          <div><label className="label">Full name</label><input className="input" required minLength={2} value={form.name} onChange={set('name')} autoComplete="name" /></div>
          <div><label className="label">Email</label><input className="input" type="email" required value={form.email} onChange={set('email')} autoComplete="email" /></div>
          <div><label className="label">Phone (optional)</label><input className="input" value={form.phone} onChange={set('phone')} autoComplete="tel" /></div>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button className="btn-gold w-full" disabled={busy}>{busy ? 'Please wait…' : `Pay ${money(plan.price)} securely`}</button>
          <p className="flex items-center justify-center gap-1.5 text-xs text-navy-600"><ShieldCheck className="h-4 w-4 text-gold-600" /> UPI, Cards & Net Banking via Razorpay. Payment is verified on our server before activation.</p>
        </form>
      )}
      {step === 'mock' && (
        <div className="space-y-4 text-center">
          <p className="rounded-lg bg-gold-50 p-3 text-sm text-gold-700">Development mock gateway — no real money is charged. Add Razorpay keys in <code>server/.env</code> for live payments.</p>
          <p className="font-serif text-3xl font-bold">{money(plan.price)}</p>
          <div className="grid grid-cols-2 gap-3">
            <button className="btn-gold" disabled={busy} onClick={() => mockPay('success')}>Simulate success</button>
            <button className="btn-outline" disabled={busy} onClick={() => mockPay('fail')}>Simulate failure</button>
          </div>
        </div>
      )}
      {step === 'success' && result && (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
          <div><p className="text-lg font-semibold">Thank you! Payment verified.</p><p className="text-sm text-navy-600">{result.planName} • {money(result.amount)} • Invoice {result.invoiceNo}</p></div>
          {result.accessLink ? (
            <div className="rounded-xl border border-gold-300 bg-gold-50 p-4 text-left text-sm">
              <p className="font-semibold">Your private access link</p>
              <p className="mt-1 text-navy-600">This browser is already signed in. Save this link to open your library on other devices — it is shown only once.</p>
              <div className="mt-2 flex items-center gap-2"><input readOnly className="input !py-1.5 text-xs" value={result.accessLink} onFocus={(e) => e.target.select()} />
                <button type="button" className="btn-outline btn-sm" onClick={() => { navigator.clipboard?.writeText(result.accessLink); toast('Link copied'); }}><Copy className="h-4 w-4" /></button></div>
            </div>
          ) : <p className="text-sm text-navy-600">The subscription was added to the account for <b>{result.email}</b>. Use your existing access link to see it in My Library.</p>}
          <div className="flex gap-3"><Link to="/library" onClick={onClose} className="btn-navy flex-1">Open My Library</Link><Link to="/explore" onClick={onClose} className="btn-outline flex-1">Browse books</Link></div>
        </div>
      )}
      {step === 'failed' && (
        <div className="space-y-4 text-center">
          <XCircle className="mx-auto h-14 w-14 text-red-500" />
          <p className="text-lg font-semibold">Payment unsuccessful</p>
          <p className="text-sm text-navy-600">{error || 'The payment could not be completed. You have not been charged for a subscription.'}</p>
          <button className="btn-gold w-full" onClick={() => { setStep('form'); setError(''); }}>Try again</button>
        </div>
      )}
    </Modal>
  );
}
