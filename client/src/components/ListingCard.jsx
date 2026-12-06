import { Link } from 'react-router-dom';
import { assetUrl, money } from '../lib.js';

export default function ListingCard({ l, query = '' }) {
  return (
    <Link to={`/listings/${l.id}${query}`} className="lcard">
      <div className="thumb" style={l.photos?.[0] ? { backgroundImage: `url(${assetUrl(l.photos[0])})` } : undefined}>{!l.photos?.[0] && 'P'}</div>
      <div className="lbody">
        <strong>{l.title}</strong>
        <div className="muted small">{l.address}</div>
        <div className="small">{l.amenities?.join(' · ')}</div>
        <div className="row">
          <span>{l.priceHour != null ? `${money(l.priceHour)}/hr` : ''} {l.priceDay != null ? `${money(l.priceDay)}/day` : ''}</span>
          <span className="muted small">{l.reviewCount ? `★ ${l.avgRating} (${l.reviewCount})` : 'New'}{l.distanceKm != null && ` · ${l.distanceKm} km`}</span>
        </div>
      </div>
    </Link>
  );
}
