import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BookOpen, Download, FolderTree, IndianRupee, TrendingUp, UserCheck, UserX, Users } from 'lucide-react';
import { adminApi, fmtDate, money } from '../api.js';
import { Badge, Spinner, statusTone, useFetch } from '../components/ui.jsx';
import { DataTable, PageHead } from './adminUi.jsx';

const NAVY = '#142a4d', GOLD = '#c9a24b';
const PIE = ['#0a1730', '#c9a24b', '#2d4a7c', '#8a6623', '#6b86b8', '#e3c97e', '#1c3763', '#b3c3e0'];

const Stat = ({ icon: I, label, value }) => (
  <div className="card flex items-center gap-4 p-5"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-gold-400"><I className="h-5 w-5" /></span>
    <div><p className="font-serif text-2xl font-bold leading-none">{value}</p><p className="mt-1 text-xs text-navy-600">{label}</p></div></div>
);
const Chart = ({ title, children }) => <div className="card p-5"><h3 className="mb-4 font-sans text-sm font-semibold">{title}</h3><div className="h-64">{children}</div></div>;

export default function Dashboard() {
  const { data, loading } = useFetch(() => adminApi.get('/admin/dashboard'));
  if (loading || !data) return <Spinner />;
  const t = data.totals;
  return (
    <>
      <PageHead title="Dashboard" subtitle="Overview of your digital library" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} label="Total users" value={t.users} /><Stat icon={UserCheck} label="Active subscribers" value={t.activeSubscribers} />
        <Stat icon={UserX} label="Expired subscribers" value={t.expiredSubscribers} /><Stat icon={BookOpen} label={`Books (${t.publishedBooks} published)`} value={t.books} />
        <Stat icon={FolderTree} label="Categories" value={t.categories} /><Stat icon={Download} label="Download requests" value={t.downloadRequests} />
        <Stat icon={IndianRupee} label="Total revenue" value={money(t.revenue)} /><Stat icon={TrendingUp} label="Revenue this month" value={money(t.monthlyRevenue)} />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Chart title="Revenue — last 12 months (₹)"><ResponsiveContainer><BarChart data={data.revenueSeries}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="label" fontSize={12} tickLine={false} /><YAxis fontSize={12} tickLine={false} axisLine={false} /><Tooltip formatter={(v) => money(v)} /><Bar dataKey="revenue" fill={GOLD} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></Chart>
        <Chart title="Download requests — last 14 days"><ResponsiveContainer><LineChart data={data.downloadSeries}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" /><XAxis dataKey="label" fontSize={12} tickLine={false} /><YAxis allowDecimals={false} fontSize={12} tickLine={false} axisLine={false} /><Tooltip /><Line type="monotone" dataKey="downloads" stroke={NAVY} strokeWidth={2.5} dot={{ r: 3 }} /></LineChart></ResponsiveContainer></Chart>
        <Chart title="Books by category"><ResponsiveContainer><BarChart data={data.booksByCategory} layout="vertical" margin={{ left: 30 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" /><XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="name" width={110} fontSize={11} tickLine={false} /><Tooltip /><Bar dataKey="value" fill={NAVY} radius={[0, 4, 4, 0]} /></BarChart></ResponsiveContainer></Chart>
        <Chart title="Subscriptions by plan">{data.subsByPlan.length ? <ResponsiveContainer><PieChart><Pie data={data.subsByPlan} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} label>{data.subsByPlan.map((_, i) => <Cell key={i} fill={PIE[i % PIE.length]} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer> : <p className="pt-24 text-center text-sm text-navy-600">No subscriptions yet</p>}</Chart>
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Recent payments</h2>
      <DataTable head={['Date', 'User', 'Plan', 'Amount', 'Status']} empty={!data.recentPayments.length && 'No payments yet'}>
        {data.recentPayments.map((p) => <tr key={p._id}><td className="td">{fmtDate(p.createdAt, true)}</td><td className="td">{p.user?.name}<p className="text-xs text-navy-600">{p.user?.email}</p></td><td className="td">{p.planName}</td><td className="td font-semibold">{money(p.amount)}</td><td className="td"><Badge tone={statusTone(p.status)}>{p.status === 'created' ? 'pending' : p.status}</Badge></td></tr>)}
      </DataTable>
    </>
  );
}
