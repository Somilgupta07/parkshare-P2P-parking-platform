import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../api/client.js';
import { Badge } from '../components/Table.jsx';
import { dt, money } from '../lib.js';

export default function MyBookings() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get('/bookings/mine').then((r) => setRows(r.data.data)).catch((e) => setError(errMsg(e))); }, []);
  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="muted">Loading...</p>;
  return (
    <>
      <h2>My bookings</h2>
      {!rows.length && <p className="muted">No bookings yet. <Link to="/">Find parking</Link></p>}
      {rows.map((b) => (
        <Link key={b.id} to={`/bookings/${b.id}`} className="card brow">
          <div><strong>{b.listing.title}</strong><div className="muted small">{b.listing.address}</div><div className="small">{dt(b.startTs)} → {dt(b.endTs)}</div></div>
          <div className="right"><Badge value={b.status} /><div>{money(b.amount)}</div></div>
        </Link>
      ))}
    </>
  );
}
