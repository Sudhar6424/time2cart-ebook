import axios from 'axios';

export const API_BASE = import.meta.env.VITE_API_URL || '';
export const assetUrl = (p) => (p ? API_BASE + p : '');

const make = (tokenKey) => {
  const inst = axios.create({ baseURL: API_BASE + '/api' });
  inst.interceptors.request.use((cfg) => {
    const t = localStorage.getItem(tokenKey);
    if (t) cfg.headers.Authorization = `Bearer ${t}`;
    return cfg;
  });
  return inst;
};

export const api = make('t2c_token'); // visitor / member
export const adminApi = make('t2c_admin_token');

adminApi.interceptors.response.use((r) => r, (e) => {
  if (e.response?.status === 401 && !location.pathname.startsWith('/admin/login')) {
    localStorage.removeItem('t2c_admin_token');
    location.href = '/admin/login';
  }
  return Promise.reject(e);
});

export const errMsg = (e, fallback = 'Something went wrong. Please try again.') =>
  e?.response?.data?.message || (e?.code === 'ERR_NETWORK' ? 'Cannot reach the server.' : fallback);

export const fmtDate = (d, withTime) => (d ? new Date(d).toLocaleString('en-IN', withTime
  ? { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
  : { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
export const daysLeft = (d) => Math.max(0, Math.ceil((new Date(d) - Date.now()) / 86400000));
