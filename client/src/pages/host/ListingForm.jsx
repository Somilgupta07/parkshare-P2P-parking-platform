import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errMsg } from '../../api/client.js';
import { MapPicker } from '../../components/Maps.jsx';
import { AMENITIES, DAYS, assetUrl } from '../../lib.js';

const EMPTY = { title: '', description: '', address: '', lat: null, lng: null, priceHour: '', priceDay: '', priceMonth: '', amenities: [], vehicleTypes: ['car'], photos: [] };
const DEFAULT_WEEK = () => DAYS.map(() => ({ enabled: false, open: '09:00', close: '18:00' }));
const num = (v) => (v === '' || v == null ? undefined : Number(v));

export default function ListingForm() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const [f, setF] = useState(EMPTY);
  const [week, setWeek] = useState(DEFAULT_WEEK());
  const [blackouts, setBlackouts] = useState([]);
  const [newBlackout, setNewBlackout] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [kyc, setKyc] = useState(null);

  useEffect(() => { if (!editing) api.get('/kyc/me').then((r) => setKyc(r.data.data)).catch(() => {}); }, [editing]);

  useEffect(() => {
    if (!editing) return;
    Promise.all([api.get(`/listings/${id}`), api.get(`/listings/${id}/availability`)]).then(([a, b]) => {
      const l = a.data.data;
      setStatus(l.status);
      setF({ title: l.title, description: l.description || '', address: l.address, lat: l.lat, lng: l.lng, priceHour: l.priceHour ?? '', priceDay: l.priceDay ?? '',
        priceMonth: l.priceMonth ?? '', amenities: l.amenities, vehicleTypes: l.vehicleTypes, photos: l.photos });
      const w = DEFAULT_WEEK();
      b.data.data.rules.forEach((r) => { if (!w[r.dayOfWeek].enabled) w[r.dayOfWeek] = { enabled: true, open: r.openTime, close: r.closeTime }; });
      setWeek(w); setBlackouts(b.data.data.blackoutDates);
    }).catch((e) => setError(errMsg(e)));
  }, [id, editing]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k, v) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => setF({ ...f, lat: p.coords.latitude, lng: p.coords.longitude }));

  const upload = async (e) => {
    const files = [...e.target.files]; if (!files.length) return;
    const fd = new FormData(); files.forEach((x) => fd.append('photos', x));
    setBusy(true); setError('');
    try { const { data } = await api.post('/uploads', fd); setF({ ...f, photos: [...f.photos, ...data.data].slice(0, 8) }); }
    catch (err) { setError(errMsg(err)); } finally { setBusy(false); e.target.value = ''; }
  };

  const save = async (e) => {
    e.preventDefault(); setError(''); setMsg('');
    if (f.lat == null) return setError('Click on the map to set the exact location');
    const payload = { title: f.title, description: f.description || undefined, address: f.address, lat: f.lat, lng: f.lng,
      priceHour: num(f.priceHour), priceDay: num(f.priceDay), priceMonth: num(f.priceMonth), amenities: f.amenities, vehicleTypes: f.vehicleTypes, photos: f.photos };
    setBusy(true);
    try {
      if (editing) { await api.patch(`/listings/${id}`, payload); setMsg('Saved.'); }
      else { const { data } = await api.post('/listings', payload); navigate(`/host/listings/${data.data.id}`, { replace: true }); }
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  const saveAvailability = async () => {
    setError(''); setMsg('');
    const rules = week.flatMap((d, i) => (d.enabled ? [{ dayOfWeek: i, openTime: d.open, closeTime: d.close }] : []));
    try { await api.put(`/listings/${id}/availability`, { rules, blackoutDates: blackouts }); setMsg('Availability saved.'); } catch (err) { setError(errMsg(err)); }
  };

  if (!editing && kyc && ['none', 'rejected'].includes(kyc.status)) {
    return (
      <div className="card narrow wide">
        <h2>ID proof required</h2>
        <p>Before you can list a parking space you need to submit a government ID for verification.</p>
        <Link className="btn" to="/host/verify">Submit ID proof</Link>
      </div>
    );
  }

  return (
    <div className="card formcard">
      <h2>{editing ? 'Edit parking space' : 'Add a parking space'}</h2>
      {editing && <p className="muted">Status: <strong>{status}</strong>{status === 'pending' && ' (waiting for admin approval)'}</p>}
      {error && <p className="error">{error}</p>}
      {msg && <p className="ok">{msg}</p>}
      <form onSubmit={save}>
        <label>Title<input value={f.title} onChange={set('title')} required minLength={3} placeholder="Covered spot near metro" /></label>
        <label>Description<textarea rows={3} value={f.description} onChange={set('description')} /></label>
        <label>Address<input value={f.address} onChange={set('address')} required minLength={5} /></label>
        <label>Exact location <span className="muted small">(click the map{f.lat != null && `; ${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}`})</span></label>
        <MapPicker lat={f.lat} lng={f.lng} onPick={(lat, lng) => setF({ ...f, lat, lng })} />
        <button type="button" className="btn ghost" onClick={locate}>Use my current location</button>
        <div className="grid3">
          <label>₹ per hour<input type="number" min="0" value={f.priceHour} onChange={set('priceHour')} /></label>
          <label>₹ per day<input type="number" min="0" value={f.priceDay} onChange={set('priceDay')} /></label>
          <label>₹ per month<input type="number" min="0" value={f.priceMonth} onChange={set('priceMonth')} /></label>
        </div>
        <p className="muted small">Set at least an hourly or a daily price. Long stays use whichever is cheaper for the guest.</p>
        <div className="chips">{AMENITIES.map((a) => <button type="button" key={a} className={`chip ${f.amenities.includes(a) ? 'on' : ''}`} onClick={() => toggle('amenities', a)}>{a}</button>)}</div>
        <div className="chips">{['car', 'suv', 'bike', 'ev'].map((v) => <button type="button" key={v} className={`chip ${f.vehicleTypes.includes(v) ? 'on' : ''}`} onClick={() => toggle('vehicleTypes', v)}>{v}</button>)}</div>
        <label>Photos (up to 8, JPG/PNG/WebP, 5 MB each)<input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={upload} /></label>
        <div className="thumbs">{f.photos.map((p) => <span key={p} className="pthumb"><img src={assetUrl(p)} alt="" /><button type="button" onClick={() => setF({ ...f, photos: f.photos.filter((x) => x !== p) })}>×</button></span>)}</div>
        <button className="btn" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save changes' : 'Create listing'}</button>
      </form>

      {editing ? (
        <div className="box">
          <h3>Availability</h3>
          <p className="muted small">Tick the days you are open. If no day is ticked the space is open 24/7. Times use India time.</p>
          {week.map((d, i) => (
            <div key={i} className="dayrow">
              <label className="inline"><input type="checkbox" checked={d.enabled} onChange={(e) => setWeek(week.map((x, j) => (j === i ? { ...x, enabled: e.target.checked } : x)))} /> {DAYS[i]}</label>
              <input type="time" disabled={!d.enabled} value={d.open} onChange={(e) => setWeek(week.map((x, j) => (j === i ? { ...x, open: e.target.value } : x)))} />
              <span>to</span>
              <input type="time" disabled={!d.enabled} value={d.close} onChange={(e) => setWeek(week.map((x, j) => (j === i ? { ...x, close: e.target.value } : x)))} />
            </div>
          ))}
          <h4>Days off</h4>
          <div className="filters">
            <input type="date" value={newBlackout} onChange={(e) => setNewBlackout(e.target.value)} />
            <button type="button" className="btn ghost" onClick={() => newBlackout && !blackouts.includes(newBlackout) && (setBlackouts([...blackouts, newBlackout].sort()), setNewBlackout(''))}>Add</button>
          </div>
          <div className="chips">{blackouts.map((b) => <button key={b} type="button" className="chip on" onClick={() => setBlackouts(blackouts.filter((x) => x !== b))}>{b} ×</button>)}</div>
          <button className="btn" onClick={saveAvailability}>Save availability</button>
        </div>
      ) : <p className="muted small">After creating the listing you can set opening hours and days off.</p>}
    </div>
  );
}
