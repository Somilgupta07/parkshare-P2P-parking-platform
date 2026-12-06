import { useEffect } from 'react';
import { MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Link } from 'react-router-dom';
import './leafletIcon.js';
import { money } from '../lib.js';

const TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTR = '&copy; OpenStreetMap contributors';

function Recenter({ center, zoom }) {
  const map = useMap();
  useEffect(() => { map.setView(center, zoom ?? map.getZoom()); }, [center[0], center[1]]); // eslint-disable-line
  return null;
}

export function ResultsMap({ center, items, query = '' }) {
  return (
    <MapContainer center={center} zoom={13} className="map">
      <TileLayer url={TILES} attribution={ATTR} />
      <Recenter center={center} />
      <Marker position={center}><Popup>Search centre</Popup></Marker>
      {items.map((l) => (
        <Marker key={l.id} position={[l.lat, l.lng]}>
          <Popup>
            <strong>{l.title}</strong><br />{l.priceHour != null ? `${money(l.priceHour)}/hr` : `${money(l.priceDay)}/day`}<br />
            <Link to={`/listings/${l.id}${query}`}>View and book</Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

function ClickPicker({ onPick }) {
  useMapEvents({ click: (e) => onPick(e.latlng.lat, e.latlng.lng) });
  return null;
}

// Click on the map to choose the exact parking location.
export function MapPicker({ lat, lng, onPick }) {
  const center = [lat ?? 28.6139, lng ?? 77.209];
  return (
    <MapContainer center={center} zoom={14} className="map small">
      <TileLayer url={TILES} attribution={ATTR} />
      <Recenter center={center} />
      <ClickPicker onPick={onPick} />
      {lat != null && <Marker position={[lat, lng]} />}
    </MapContainer>
  );
}

export function StaticMap({ lat, lng, title }) {
  return (
    <MapContainer center={[lat, lng]} zoom={15} className="map small" scrollWheelZoom={false}>
      <TileLayer url={TILES} attribution={ATTR} />
      <Marker position={[lat, lng]}><Popup>{title}</Popup></Marker>
    </MapContainer>
  );
}
