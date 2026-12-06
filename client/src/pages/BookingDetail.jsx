import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, errMsg } from '../api/client.js';
import { Badge } from '../components/Table.jsx';
import { dt, money } from '../lib.js';

function loadRazorpay() {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = resolve; s.onerror = () => reject(new Error('Could not load Razorpay'));
    document.body.appendChild(s);
  });
}

export default function BookingDetail() {
  const { id } = useParams();
  const [b, setB] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState({ rating: 5, comment: '' });
  const [left, setLeft] = useState(0);

  const load = useCallback(() => api.get(`/bookings/${id}`).then((r) => setB(r.data.data)).catch((e) => setError(errMsg(e))), [id]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => { // countdown for the 10 minute payment hold
    if (b?.status !== 'PENDING') return undefined;
    const t = setInterval(() => {
      const s = Math.max(0, Math.floor((new Date(b.expiresAt) - Date.now()) / 1000));
      setLeft(s); if (s === 0) { clearInterval(t); load(); }
    }, 1000);
    return () => clearInterval(t);
  }, [b, load]);

  const run = async (fn) => { setBusy(true); setError(''); setMsg(''); try { await fn(); await load(); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); } };

  const pay = () => run(async () => {
    if (b.payment.testMode) { await api.post('/payments/mock-pay', { bookingId: b.id }); return; }
    await loadRazorpay();
    await new Promise((resolve, reject) => {
      const rz = new window.Razorpay({
        key: b.payment.keyId, order_id: b.payment.orderId, amount: Math.round(b.payment.amount * 100), currency: 'INR',
        name: 'ParkShare', description: b.listing.title,
        handler: async (resp) => { try { await api.post('/payments/verify', resp); resolve(); } catch (e) { reject(e); } },
        modal: { ondismiss: () => reject(new Error('Payment cancelled')) },
      });
      rz.open();
    });
  });

  const cancel = () => confirm('Cancel this booking?') && run(async () => { const r = await api.post(`/bookings/${id}/cancel`); setMsg(r.data.data.message); });
  const submitReview = () => run(async () => { await api.post(`/bookings/${id}/review`, { rating: Number(review.rating), comment: review.comment || undefined }); setMsg('Thanks for your review!'); });

  if (error && !b) return <p className="error">{error}</p>;
  if (!b) return <p className="muted">Loading...</p>;
  const mm = String(Math.floor(left / 60)).padStart(2, '0'), ss = String(left % 60).padStart(2, '0');

  return (
    <div className="card narrow wide">
      <div className="row"><h2>{b.listing.title}</h2><Badge value={b.status} /></div>
      <p className="muted">{b.listing.address} · <Link to={`/listings/${b.listing.id}`}>View listing</Link></p>
      <p>{dt(b.startTs)} → {dt(b.endTs)}</p>
      <p><strong>{money(b.amount)}</strong></p>
      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}

      {b.status === 'PENDING' && b.payment && (
        <div className="box">
          <p>Slot held for <strong>{mm}:{ss}</strong>. Pay to confirm your booking.</p>
          {b.payment.testMode && <p className="muted small">Test mode: no real money is charged.</p>}
          <button className="btn" onClick={pay} disabled={busy}>{busy ? 'Processing...' : `Pay ${money(b.payment.amount)}${b.payment.testMode ? ' (test mode)' : ''}`}</button>
        </div>
      )}

      {b.qrToken && (
        <div className="box center">
          <p><strong>Show this QR code to the host on arrival</strong></p>
          <QRCodeSVG value={b.qrToken} size={200} />
          <p className="small muted codebox">{b.qrToken}</p>
          <p className="small">Host: {b.host.name} {b.host.phone && `· ${b.host.phone}`}</p>
          <a className="btn ghost" target="_blank" rel="noreferrer"
            href={`https://www.google.com/maps/dir/?api=1&destination=${b.listing.lat},${b.listing.lng}`}>Get directions</a>
        </div>
      )}

      {['PENDING', 'CONFIRMED'].includes(b.status) && <button className="btn ghost" onClick={cancel} disabled={busy}>Cancel booking</button>}
      {b.status === 'CONFIRMED' && <p className="muted small">{b.refundPolicy}</p>}

      {b.canReview && (
        <div className="box">
          <h3>Rate your stay</h3>
          <label>Rating<select value={review.rating} onChange={(e) => setReview({ ...review, rating: e.target.value })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)}</option>)}</select></label>
          <label>Comment<textarea rows={3} value={review.comment} onChange={(e) => setReview({ ...review, comment: e.target.value })} /></label>
          <button className="btn" onClick={submitReview} disabled={busy}>Submit review</button>
        </div>
      )}
    </div>
  );
}
