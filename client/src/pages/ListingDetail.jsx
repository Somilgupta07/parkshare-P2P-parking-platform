import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, errMsg } from '../api/client.js';
import { StaticMap } from '../components/Maps.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { DAYS, assetUrl, dt, estimate, money, toLocalInput } from '../lib.js';

export default function ListingDetail() {
  const { id } = useParams();
  const [sp] = useSearchParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [l, setL] = useState(null);
  const [avail, setAvail] = useState({ rules: [], blackoutDates: [] });
  const [reviews, setReviews] = useState([]);
  const [photo, setPhoto] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [when, setWhen] = useState({ start: sp.get('start') || '', end: sp.get('end') || '' });

  useEffect(() => {
    Promise.all([api.get(`/listings/${id}`), api.get(`/listings/${id}/availability`), api.get(`/listings/${id}/reviews`)])
      .then(([a, b, c]) => { setL(a.data.data); setAvail(b.data.data); setReviews(c.data.data); })
      .catch((e) => setError(errMsg(e)));
  }, [id]);

  const est = useMemo(() => l && when.start && when.end ? estimate(l, when.start, when.end) : null, [l, when]);

  const book = async () => {
    if (!user) return navigate('/login', { state: { from: { pathname: `/listings/${id}` } } });
    setBusy(true); setError('');
    try {
      const { data } = await api.post('/bookings', { listingId: id, start: new Date(when.start).toISOString(), end: new Date(when.end).toISOString() });
      navigate(`/bookings/${data.data.id}`);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  };

  if (error && !l) return <p className="error">{error}</p>;
  if (!l) return <p className="muted">Loading...</p>;
  const isOwner = user?.id === l.hostId;

  return (
    <div className="detail">
      <section>
        <div className="gallery">
          <div className="hero" style={l.photos[photo] ? { backgroundImage: `url(${assetUrl(l.photos[photo])})` } : undefined}>{!l.photos.length && 'No photos yet'}</div>
          <div className="thumbs">{l.photos.map((p, i) => <img key={p} src={assetUrl(p)} alt="" className={i === photo ? 'on' : ''} onClick={() => setPhoto(i)} />)}</div>
        </div>
        <h1>{l.title}</h1>
        <p className="muted">{l.address} · Hosted by {l.hostName || 'Host'} · {l.reviewCount ? `★ ${l.avgRating} (${l.reviewCount} reviews)` : 'No reviews yet'}</p>
        {l.status !== 'approved' && <p className="error">Status: {l.status}{l.rejectionReason && ` - ${l.rejectionReason}`} (only you can see this)</p>}
        <p>{l.description}</p>
        <p><strong>Amenities:</strong> {l.amenities.join(', ') || '-'} · <strong>Vehicles:</strong> {l.vehicleTypes.join(', ')}</p>
        <StaticMap lat={l.lat} lng={l.lng} title={l.title} />
        <h3>Opening hours</h3>
        {avail.rules.length ? <ul>{avail.rules.map((r, i) => <li key={i}>{DAYS[r.dayOfWeek]}: {r.openTime} - {r.closeTime}</li>)}</ul> : <p className="muted">Open 24/7</p>}
        {avail.blackoutDates.length > 0 && <p className="muted small">Unavailable on: {avail.blackoutDates.join(', ')}</p>}
        <h3>Reviews</h3>
        {reviews.length ? reviews.map((r) => (
          <div key={r.id} className="review"><strong>{'★'.repeat(r.rating)}</strong> {r.seekerName || 'Guest'} <span className="muted small">{dt(r.createdAt)}</span><div>{r.comment}</div></div>
        )) : <p className="muted">No reviews yet.</p>}
      </section>

      <aside className="card sticky">
        <h3>{l.priceHour != null && `${money(l.priceHour)}/hr`} {l.priceDay != null && <span className="muted">· {money(l.priceDay)}/day</span>}</h3>
        {isOwner ? <p className="muted">This is your listing. <Link to={`/host/listings/${l.id}`}>Edit</Link></p> : (
          <>
            <label>From<input type="datetime-local" min={toLocalInput(new Date())} value={when.start} onChange={(e) => setWhen({ ...when, start: e.target.value })} /></label>
            <label>To<input type="datetime-local" min={when.start} value={when.end} onChange={(e) => setWhen({ ...when, end: e.target.value })} /></label>
            {est && <p><strong>{money(est.amount)}</strong> <span className="muted">for {est.hours} hour{est.hours > 1 ? 's' : ''}</span></p>}
            {error && <p className="error">{error}</p>}
            <button className="btn full" disabled={busy || !est || l.status !== 'approved'} onClick={book}>{busy ? 'Reserving...' : user ? 'Reserve and pay' : 'Login to book'}</button>
            <p className="muted small">The slot is held for 10 minutes while you pay.</p>
          </>
        )}
      </aside>
    </div>
  );
}
