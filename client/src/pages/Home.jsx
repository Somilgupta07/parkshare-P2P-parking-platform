import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../api/client.js';
import ListingCard from '../components/ListingCard.jsx';
import { ResultsMap } from '../components/Maps.jsx';
import { AMENITIES, CITIES, toLocalInput } from '../lib.js';

export default function Home() {
  const [city, setCity] = useState('Delhi');
  const [center, setCenter] = useState(CITIES.Delhi);
  const [f, setF] = useState({ radiusKm: 5, maxPrice: '', vehicle: '', start: '', end: '', amenities: [], sort: 'distance' });
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const search = useCallback(async (c = center) => {
    setLoading(true); setError('');
    try {
      const params = { lat: c[0], lng: c[1], radiusKm: f.radiusKm, sort: f.sort, limit: 50 };
      if (f.maxPrice) params.maxPrice = f.maxPrice;
      if (f.vehicle) params.vehicle = f.vehicle;
      if (f.amenities.length) params.amenities = f.amenities.join(',');
      if (f.start && f.end) { params.start = new Date(f.start).toISOString(); params.end = new Date(f.end).toISOString(); }
      const { data } = await api.get('/search', { params });
      setItems(data.data);
    } catch (e) { setError(errMsg(e)); } finally { setLoading(false); }
  }, [center, f]);

  useEffect(() => { search(); }, []); // eslint-disable-line

  const pickCity = (name) => { setCity(name); setCenter(CITIES[name]); search(CITIES[name]); };
  const locate = () => navigator.geolocation?.getCurrentPosition((p) => {
    const c = [p.coords.latitude, p.coords.longitude]; setCity(''); setCenter(c); search(c);
  }, () => setError('Could not get your location'));
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleAmenity = (a) => setF({ ...f, amenities: f.amenities.includes(a) ? f.amenities.filter((x) => x !== a) : [...f.amenities, a] });
  const qs = f.start && f.end ? `?start=${encodeURIComponent(f.start)}&end=${encodeURIComponent(f.end)}` : '';

  return (
    <>
      <div className="card filterbar">
        <label>City
          <select value={city} onChange={(e) => pickCity(e.target.value)}>
            <option value="">Custom location</option>
            {Object.keys(CITIES).map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <button className="btn ghost" onClick={locate}>Use my location</button>
        <label>Radius (km)<input type="number" min="1" max="50" value={f.radiusKm} onChange={set('radiusKm')} /></label>
        <label>Max ₹/hr<input type="number" min="0" value={f.maxPrice} onChange={set('maxPrice')} /></label>
        <label>Vehicle
          <select value={f.vehicle} onChange={set('vehicle')}><option value="">Any</option><option value="car">Car</option><option value="suv">SUV</option><option value="bike">Bike</option><option value="ev">EV</option></select>
        </label>
        <label>From<input type="datetime-local" min={toLocalInput(new Date())} value={f.start} onChange={set('start')} /></label>
        <label>To<input type="datetime-local" min={f.start} value={f.end} onChange={set('end')} /></label>
        <label>Sort
          <select value={f.sort} onChange={set('sort')}><option value="distance">Nearest</option><option value="price">Cheapest</option><option value="rating">Top rated</option></select>
        </label>
        <div className="chips">
          {AMENITIES.map((a) => <button key={a} type="button" className={`chip ${f.amenities.includes(a) ? 'on' : ''}`} onClick={() => toggleAmenity(a)}>{a}</button>)}
        </div>
        <button className="btn" onClick={() => search()} disabled={loading}>{loading ? 'Searching...' : 'Search'}</button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="split">
        <div className="list">
          <p className="muted">{items.length} parking spot{items.length === 1 ? '' : 's'} found{qs && ' for your time'}</p>
          {items.map((l) => <ListingCard key={l.id} l={l} query={qs} />)}
          {!loading && !items.length && <p className="muted">No spots found. Try a bigger radius or different filters.</p>}
        </div>
        <ResultsMap center={center} items={items} query={qs} />
      </div>
    </>
  );
}
