import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errMsg } from '../api.js';
import { Logo } from '../components/Layout.jsx';
import { Spinner } from '../components/ui.jsx';
import { useSession } from '../session.jsx';

// Opened from a private access link issued by the admin or after checkout. There is no form here.
export default function Access() {
  const { token } = useParams();
  const { setToken } = useSession();
  const nav = useNavigate();
  const [error, setError] = useState('');
  useEffect(() => {
    api.post('/library/access/exchange', { token })
      .then((r) => { setToken(r.data.token); nav('/library', { replace: true }); })
      .catch((e) => setError(errMsg(e, 'This access link is not valid.')));
  }, [token]); // eslint-disable-line
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-paper p-6 text-center">
      <Logo />
      {error ? (
        <><p className="mt-8 max-w-md text-red-700">{error}</p><p className="mt-2 max-w-md text-sm text-navy-600">Please contact support for a new access link.</p><Link to="/" className="btn-navy mt-6">Go to homepage</Link></>
      ) : <><Spinner /><p className="text-sm text-navy-600">Opening your library…</p></>}
    </div>
  );
}
