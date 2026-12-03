import { useState } from 'react';
import { Check, Download } from 'lucide-react';
import { api, money } from '../api.js';
import { SectionTitle, Spinner, useFetch } from '../components/ui.jsx';
import Checkout from '../components/Checkout.jsx';

export function PlanGrid() {
  const { data, loading } = useFetch(() => api.get('/plans'));
  const [plan, setPlan] = useState(null);
  if (loading) return <Spinner />;
  const best = data?.find((p) => p.type === 'yearly')?.id;
  return (
    <>
      <div className="mx-auto grid max-w-6xl gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {data?.map((p) => (
          <div key={p.id} className={`card relative flex flex-col p-6 transition hover:-translate-y-1 hover:shadow-lift ${p.id === best ? 'border-gold-500 ring-2 ring-gold-500/40' : ''}`}>
            {p.id === best && <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-gold-500 px-3 py-0.5 text-xs font-bold text-navy-950">BEST VALUE</span>}
            <h3 className="text-xl font-bold">{p.name}</h3>
            <p className="mt-3"><span className="font-serif text-4xl font-bold text-navy-900">{money(p.price)}</span><span className="text-sm text-navy-600"> / {p.durationDays} days</span></p>
            <p className="mt-2 flex items-center gap-1.5 text-sm text-navy-600"><Download className="h-4 w-4 text-gold-600" />{p.downloadLimit ? `${p.downloadLimit} downloads` : 'Unlimited downloads'}</p>
            <ul className="mt-4 flex-1 space-y-2 text-sm">
              {p.features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />{f}</li>)}
              <li className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />{p.allowedCategories.length ? `Categories: ${p.allowedCategories.join(', ')}` : 'All categories'}</li>
            </ul>
            <button className={`${p.id === best ? 'btn-gold' : 'btn-navy'} mt-6 w-full`} onClick={() => setPlan(p)}>Choose {p.name}</button>
          </div>
        ))}
      </div>
      {data?.length === 0 && <p className="text-center text-navy-600">No plans are available right now.</p>}
      {plan && <Checkout plan={plan} onClose={() => setPlan(null)} />}
    </>
  );
}

export default function Plans() {
  return (
    <div className="container-x py-14">
      <SectionTitle center eyebrow="Subscription" title="Choose your plan" subtitle="Read free books online anytime. Subscribe to unlock premium books and secure downloads." />
      <div className="mt-12"><PlanGrid /></div>
      <div className="mx-auto mt-14 max-w-3xl rounded-2xl bg-white p-6 text-sm text-navy-600 shadow-card">
        <h3 className="mb-2 font-sans text-base font-semibold text-navy-900">Good to know</h3>
        <ul className="list-disc space-y-1 pl-5">
          <li>Browsing and reading free books needs no account.</li>
          <li>After payment you receive a private access link for My Library — there is no password to remember.</li>
          <li>Subscriptions are activated only after your payment is verified by our server.</li>
        </ul>
      </div>
    </div>
  );
}
