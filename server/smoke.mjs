// End-to-end smoke test against a running dev API (npm start). Usage: node smoke.mjs
const B = process.env.API || 'http://localhost:5000/api';
let fails = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const call = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let data; const ct = r.headers.get('content-type') || ''; data = ct.includes('json') ? await r.json() : await r.arrayBuffer();
  return { status: r.status, data };
};

const home = await call('GET', '/books/home');
ok(home.status === 200 && home.data.totals.books >= 6, 'home lists demo books');
const cats = await call('GET', '/categories'); ok(cats.data.length === 16, '16 default categories');
const plans = await call('GET', '/plans'); ok(plans.data.length === 4, '4 default plans');
const free = home.data.recent.find((b) => b.access === 'free');
const prem = home.data.recent.find((b) => b.access === 'subscription');

// anonymous reading
let rs = await call('POST', `/books/${free.id}/read-session`);
ok(rs.status === 200 && rs.data.streamUrl.startsWith('/api/stream/'), 'anonymous read-session for free book');
const st = await fetch(B.replace('/api', '') + rs.data.streamUrl);
const buf = Buffer.from(await st.arrayBuffer());
ok(st.status === 200 && buf.slice(0, 5).toString() === '%PDF-', 'stream returns PDF');
ok(!(await call('GET', '/books/' + free.id)).data.fileKey, 'file key not exposed');
rs = await call('POST', `/books/${prem.id}/read-session`); ok(rs.status === 402, 'premium book blocked for anonymous (402)');
ok((await fetch(B.replace('/api', '') + '/api/stream/garbage')).status === 401, 'bad stream token rejected');

// anonymous download is not possible
ok((await call('POST', '/library/downloads', { bookId: free.id })).status === 401, 'download requires member session');

// checkout (mock gateway)
const email = `smoke${Date.now()}@example.com`;
const order = await call('POST', '/payments/order', { planId: plans.data[0].id, name: 'Smoke Test', email });
ok(order.status === 200 && order.data.mock, 'order created');
const fail = await call('POST', '/payments/mock-pay', { orderId: order.data.orderId, outcome: 'fail' });
ok(fail.status === 402, 'failed payment recorded');
const order2 = await call('POST', '/payments/order', { planId: plans.data[0].id, name: 'Smoke Test', email });
const paid = await call('POST', '/payments/mock-pay', { orderId: order2.data.orderId, outcome: 'success' });
ok(paid.status === 200 && paid.data.accessToken && paid.data.accessLink, 'payment verified, access link issued');
const tok = paid.data.accessToken;
const me = await call('GET', '/library/me', null, tok); ok(me.data.subscription?.planName === 'Monthly', 'subscription active after payment');
// second payment with same email must NOT reveal another link
const o3 = await call('POST', '/payments/order', { planId: plans.data[0].id, name: 'x y', email });
const p3 = await call('POST', '/payments/mock-pay', { orderId: o3.data.orderId, outcome: 'success' });
ok(p3.status === 200 && !p3.data.accessToken && !p3.data.accessLink, 'no link re-issued for existing account');

// access link exchange
const raw = paid.data.accessLink.split('/access/')[1];
const ex = await call('POST', '/library/access/exchange', { token: raw }); ok(ex.status === 200 && ex.data.token, 'access link exchange works');
ok((await call('POST', '/library/access/exchange', { token: 'a'.repeat(64) })).status === 401, 'invalid access link rejected');

// member reads premium + progress + bookmark
rs = await call('POST', `/books/${prem.id}/read-session`, null, tok); ok(rs.status === 200, 'member can read premium book');
ok((await call('PUT', '/library/progress', { bookId: prem.id, page: 3, progress: 40 }, tok)).status === 200, 'progress saved');
rs = await call('POST', `/books/${prem.id}/read-session`, null, tok); ok(rs.data.progress?.page === 3, 'last page remembered');
ok((await call('POST', '/library/bookmarks', { bookId: prem.id, page: 2, label: 'P2' }, tok)).status === 201, 'bookmark created');

// downloads
const dl = await call('POST', '/library/downloads', { bookId: prem.id }, tok);
ok(dl.status === 200 && dl.data.url, 'download authorised');
const f1 = await fetch(B.replace('/api', '') + dl.data.url); ok(f1.status === 200 && f1.headers.get('content-disposition')?.includes('attachment'), 'download streams as attachment');
const f2 = await fetch(B.replace('/api', '') + dl.data.url); ok(f2.status === 403, 'download link is single-use');
const list = await call('GET', '/library/downloads', null, tok); ok(list.data.length === 1 && list.data[0].status === 'completed', 'My Downloads shows record');
for (let i = 0; i < 4; i++) await call('POST', '/library/downloads', { bookId: free.id }, tok);
const over = await call('POST', '/library/downloads', { bookId: free.id }, tok); ok(over.status === 403 && over.data.code === 'LIMIT_REACHED', 'plan download limit enforced (5)');

// admin
ok((await call('GET', '/admin/dashboard')).status === 401, 'admin API requires auth');
ok((await call('GET', '/admin/dashboard', null, tok)).status === 401, 'member token cannot use admin API');
const al = await call('POST', '/admin/auth/login', { email: 'admin@time2cart.com', password: 'wrong' }); ok(al.status === 401, 'bad admin password rejected');
const login = await call('POST', '/admin/auth/login', { email: 'admin@time2cart.com', password: 'ChangeMe@12345' }); ok(login.status === 200, 'admin login');
const A = login.data.token;
const dash = await call('GET', '/admin/dashboard', null, A);
ok(dash.status === 200 && dash.data.totals.activeSubscribers >= 1 && dash.data.totals.revenue >= 198, 'dashboard stats');
const users = await call('GET', '/admin/users?filter=active', null, A); ok(users.data.items.some((u) => u.email === email), 'subscription users: active filter');
ok((await call('GET', '/admin/users?filter=failed', null, A)).data.items.some((u) => u.email === email), 'subscription users: failed payments filter');
const dls = await call('GET', '/admin/downloads', null, A); ok(dls.data.total >= 6, 'admin download history');
const rec = dls.data.items.find((d) => d.status === 'completed');
ok((await call('POST', `/admin/downloads/${rec._id}/revoke`, {}, A)).status === 200, 'admin revoke download');
const uid = users.data.items.find((u) => u.email === email).id;
const det = await call('GET', '/admin/users/' + uid, null, A); ok(det.data.subscriptions.length === 2 && det.data.payments.length === 3, 'user detail (2 subs, 3 payments)');
const sub = det.data.subscriptions[0];
ok((await call('POST', `/admin/subscriptions/${sub._id}/deactivate`, {}, A)).status === 200, 'deactivate subscription');
ok((await call('POST', `/admin/subscriptions/${sub._id}/extend`, { days: 10 }, A)).status === 200, 'extend subscription');
ok((await call('PATCH', `/admin/users/${uid}/block`, { blocked: true }, A)).status === 200, 'block user');
ok((await call('GET', '/library/me', null, tok)).status === 403, 'blocked user rejected');
await call('PATCH', `/admin/users/${uid}/block`, { blocked: false }, A);
const nu = await call('POST', '/admin/users', { name: 'Invited', email: `inv${Date.now()}@example.com` }, A); ok(nu.status === 201 && nu.data.accessLink, 'admin creates user + link');
// category + book CRUD (multipart)
const fd = new FormData(); fd.append('name', 'Smoke Cat');
let r = await fetch(B + '/admin/categories', { method: 'POST', headers: { Authorization: 'Bearer ' + A }, body: fd }); const cat = await r.json(); ok(r.status === 201, 'category created');
const fd2 = new FormData(); fd2.append('title', 'Bad'); fd2.append('author', 'X'); fd2.append('category', cat._id); fd2.append('file', new Blob(['not a pdf at all'], { type: 'application/pdf' }), 'x.pdf');
r = await fetch(B + '/admin/books', { method: 'POST', headers: { Authorization: 'Bearer ' + A }, body: fd2 }); ok(r.status === 400, 'fake PDF rejected by magic-byte check');
const pdf = Buffer.from(buf);
const fd3 = new FormData(); fd3.append('title', 'Uploaded'); fd3.append('author', 'Y'); fd3.append('category', cat._id); fd3.append('published', 'true'); fd3.append('file', new Blob([pdf], { type: 'application/pdf' }), 'ok.pdf');
r = await fetch(B + '/admin/books', { method: 'POST', headers: { Authorization: 'Bearer ' + A }, body: fd3 }); const nb = await r.json(); ok(r.status === 201, 'real PDF uploaded');
ok((await call('DELETE', '/admin/categories/' + cat._id, null, A)).status === 409, 'category with books cannot be deleted');
ok((await call('DELETE', '/admin/books/' + nb.id, null, A)).status === 200, 'book deleted');
ok((await call('DELETE', '/admin/categories/' + cat._id, null, A)).status === 200, 'empty category deleted');
const logs = await call('GET', '/admin/logs', null, A); ok(logs.data.total > 5, 'audit log recorded');
const notes = await call('GET', '/library/notifications', null, ex.data.token); ok(notes.data.some((n) => n.type === 'payment_success') && notes.data.some((n) => n.type === 'new_book'), 'notifications (payment + new book)');
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED');
process.exit(fails ? 1 : 0);
