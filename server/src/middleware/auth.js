import { Admin, User } from '../models/index.js';
import { verify, HttpError, wrap } from '../utils/helpers.js';

const bearer = (req) => {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
};

async function loadUser(token) {
  const p = verify(token, 'user');
  const user = await User.findById(p.sub);
  if (!user) throw new HttpError(401, 'Session invalid');
  if (user.blocked) throw new HttpError(403, 'This account has been blocked. Please contact support.', 'BLOCKED');
  return user;
}
async function loadAdmin(token) {
  const p = verify(token, 'admin');
  const admin = await Admin.findById(p.sub);
  if (!admin) throw new HttpError(401, 'Session invalid');
  return admin;
}

const fail = (e) => (e instanceof HttpError ? e : new HttpError(401, 'Authentication required'));

export const requireUser = wrap(async (req, _res, next) => {
  const t = bearer(req);
  if (!t) throw new HttpError(401, 'Authentication required');
  try { req.user = await loadUser(t); } catch (e) { throw fail(e); }
  next();
});

export const requireAdmin = wrap(async (req, _res, next) => {
  const t = bearer(req);
  if (!t) throw new HttpError(401, 'Admin authentication required');
  try { req.admin = await loadAdmin(t); } catch (e) { throw fail(e); }
  next();
});

// Optional identity: sets req.user or req.admin when a valid token is supplied; blocked users still error.
export const identify = wrap(async (req, _res, next) => {
  const t = bearer(req);
  if (t) {
    try { req.user = await loadUser(t); }
    catch (e) {
      if (e instanceof HttpError && e.status === 403) throw e;
      try { req.admin = await loadAdmin(t); } catch { /* anonymous */ }
    }
  }
  next();
});
