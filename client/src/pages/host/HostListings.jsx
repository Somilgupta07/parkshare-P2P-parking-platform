import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../../api/client.js';
import { Badge } from '../../components/Table.jsx';
import { money } from '../../lib.js';

export default function HostListings() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.get('/listings/mine').then((r) => setRows(r.data.data)).catch((e) => setError(errMsg(e))), []);
  useEffect(() => { load(); }, [load]);
  const toggle = async (l) => { try { await api.patch(`/listings/${l.id}/active`, { active: l.status === 'inactive' }); load(); } catch (e) { alert(errMsg(e)); } };

  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="muted">Loading...</p>;
  return (
    <>
      <div className="row"><h2>My parking spaces</h2><Link className="btn" to="/host/listings/new">+ Add parking space</Link></div>
      {!rows.length && <p className="muted">You have not listed any space yet.</p>}
      <table>
        <thead><tr><th>Title</th><th>Address</th><th>Price</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.id}>
              <td><Link to={`/listings/${l.id}`}>{l.title}</Link></td><td>{l.address}</td>
              <td>{l.priceHour != null ? `${money(l.priceHour)}/hr` : `${money(l.priceDay)}/day`}</td>
              <td><Badge value={l.status} />{l.rejectionReason && <div className="small error">{l.rejectionReason}</div>}</td>
              <td className="actions">
                <Link className="btn ghost" to={`/host/listings/${l.id}`}>Edit</Link>
                {['approved', 'inactive'].includes(l.status) && <button className="btn ghost" onClick={() => toggle(l)}>{l.status === 'inactive' ? 'Activate' : 'Deactivate'}</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
