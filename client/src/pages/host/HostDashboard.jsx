import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../../api/client.js';
import QrScanner from '../../components/QrScanner.jsx';
import { Badge } from '../../components/Table.jsx';
import { dt, money } from '../../lib.js';

const Stat = ({ label, value }) => <div className="card stat"><div className="muted">{label}</div><div className="big">{value}</div></div>;

export default function HostDashboard() {
  const [d, setD] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [kyc, setKyc] = useState(null);
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState({ type: '', text: '' });
  const [error, setError] = useState('');

  const load = useCallback(() => api.get('/host/dashboard').then((r) => setD(r.data.data)).catch((e) => setError(errMsg(e))), []);
  useEffect(() => { load(); api.get('/host/payouts').then((r) => setPayouts(r.data.data)).catch(() => {}); api.get('/kyc/me').then((r) => setKyc(r.data.data)).catch(() => {}); }, [load]);

  const doCheckIn = async (value) => {
    setMsg({ type: '', text: '' });
    try {
      const { data } = await api.post('/host/checkin', { token: value.trim() });
      setMsg({ type: 'ok', text: `Checked in: ${data.data.seeker.name || 'guest'} at ${data.data.listing.title}` });
      setToken(''); load();
    } catch (err) { setMsg({ type: 'error', text: errMsg(err) }); }
  };
  const checkIn = (e) => { e.preventDefault(); doCheckIn(token); };
  const complete = async (id) => { try { await api.post(`/host/bookings/${id}/complete`); load(); } catch (err) { alert(errMsg(err)); } };

  if (error) return <p className="error">{error}</p>;
  if (!d) return <p className="muted">Loading...</p>;
  const n = (o, k) => o[k] ?? 0;

  return (
    <>
      {kyc && kyc.status !== 'verified' && (
        <div className="card box">
          {kyc.status === 'pending' ? <p>Your ID is under review. Listings go live after an admin verifies it.</p>
            : <p className="error">{kyc.status === 'rejected' ? `Your ID was rejected: ${kyc.submission?.rejectionReason}. ` : ''}Submit your ID proof to publish parking spaces. <Link to="/host/verify">Verify now</Link></p>}
        </div>
      )}
      <div className="tabs"><Link to="/host/verify">ID verification</Link><Link to="/host/listings">My listings</Link><Link to="/host/listings/new">+ Add parking space</Link></div>
      <div className="grid">
        <Stat label="Total earnings" value={money(d.earnings.total)} />
        <Stat label="Pending payout" value={money(d.earnings.pending)} />
        <Stat label="Paid out" value={money(d.earnings.paid)} />
        <Stat label="Approved listings" value={n(d.listings, 'approved')} />
        <Stat label="Awaiting approval" value={n(d.listings, 'pending')} />
        <Stat label="Completed bookings" value={n(d.bookings, 'COMPLETED')} />
      </div>

      <div className="card box">
        <h3>Check in a guest</h3>
        <p className="muted small">Ask the guest to show their QR code, then type or paste the code below. Opens 15 minutes before the booking starts.</p>
        <form onSubmit={checkIn} className="filters">
          <input placeholder="Booking code" value={token} onChange={(e) => setToken(e.target.value)} required />
          <button className="btn">Check in</button>
        </form>
        <QrScanner onScan={(t) => { setToken(t); doCheckIn(t); }} />
        {msg.text && <p className={msg.type}>{msg.text}</p>}
      </div>

      <h3>Upcoming bookings</h3>
      <table>
        <thead><tr><th>Listing</th><th>Guest</th><th>From</th><th>To</th><th>You earn</th><th>Status</th><th /></tr></thead>
        <tbody>
          {d.upcoming.map((b) => (
            <tr key={b.id}><td>{b.title}</td><td>{b.seekerName || '-'}</td><td>{dt(b.startTs)}</td><td>{dt(b.endTs)}</td><td>{money(b.earning)}</td>
              <td><Badge value={b.status} /></td>
              <td>{b.status === 'CHECKED_IN' && <button className="btn ghost" onClick={() => complete(b.id)}>Mark completed</button>}</td></tr>
          ))}
        </tbody>
      </table>
      {!d.upcoming.length && <p className="muted">No upcoming bookings.</p>}

      <h3>Payouts</h3>
      <table>
        <thead><tr><th>Date</th><th>Listing</th><th>Amount</th><th>Status</th><th>Reference</th></tr></thead>
        <tbody>
          {payouts.map((p) => (
            <tr key={p.id}><td>{dt(p.createdAt)}</td><td>{p.title}</td><td>{money(p.amount)}</td><td><Badge value={p.status} /></td><td>{p.reference || '-'}</td></tr>
          ))}
        </tbody>
      </table>
      {!payouts.length && <p className="muted">Payouts appear here after guests pay. The platform transfers them to you and adds the reference.</p>}
    </>
  );
}
