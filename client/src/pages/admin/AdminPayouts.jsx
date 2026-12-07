import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../api/client.js';
import { Badge, Pager } from '../../components/Table.jsx';
import { dt, money } from '../../lib.js';

export default function AdminPayouts() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get('/admin/payouts', { params: { page, ...(status && { status }) } })
      .then((r) => { setRows(r.data.data); setMeta(r.data.meta); setError(''); }).catch((e) => setError(errMsg(e)));
  }, [status, page]);
  useEffect(load, [load]);

  const markPaid = async (p) => {
    const reference = prompt(`Transferred ${money(p.amount)} to ${p.hostName || p.hostPhone}?\nEnter the UPI / bank reference (optional):`);
    if (reference === null) return;
    try { await api.patch(`/admin/payouts/${p.id}`, { status: 'paid', reference: reference || undefined }); load(); } catch (e) { alert(errMsg(e)); }
  };

  return (
    <>
      <p className="muted">Send the money to the host by UPI or bank transfer, then mark the payout as paid and add the reference.</p>
      <div className="filters">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option><option>pending</option><option>processing</option><option>paid</option><option>failed</option>
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      <table>
        <thead><tr><th>Created</th><th>Host</th><th>Listing</th><th>Amount</th><th>Status</th><th>Reference</th><th /></tr></thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td>{dt(p.createdAt)}</td><td>{p.hostName || '-'}<div className="muted small">{p.hostPhone}</div></td><td>{p.listingTitle}</td>
              <td>{money(p.amount)}</td><td><Badge value={p.status} /></td><td>{p.reference || '-'}</td>
              <td>{['pending', 'processing'].includes(p.status) && <button className="btn" onClick={() => markPaid(p)}>Mark paid</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && !error && <p className="muted">No payouts.</p>}
      <Pager meta={meta} onPage={setPage} />
    </>
  );
}
