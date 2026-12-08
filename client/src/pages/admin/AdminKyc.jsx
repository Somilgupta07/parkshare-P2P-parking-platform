import { useCallback, useEffect, useState } from 'react';
import { api, errMsg } from '../../api/client.js';
import { Badge, Pager } from '../../components/Table.jsx';
import { dt } from '../../lib.js';

const DOCS = { aadhaar: 'Aadhaar', pan: 'PAN', driving_license: 'Driving licence', voter_id: 'Voter ID', passport: 'Passport' };

export default function AdminKyc() {
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [status, setStatus] = useState('pending');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    api.get('/admin/kyc', { params: { page, ...(status && { status }) } })
      .then((r) => { setRows(r.data.data); setMeta(r.data.meta); setError(''); }).catch((e) => setError(errMsg(e)));
  }, [status, page]);
  useEffect(load, [load]);

  // The document needs the login token, so it is fetched as a blob and opened in a new tab.
  const view = async (k) => {
    const w = window.open('', '_blank');
    try {
      const { data } = await api.get(`/admin/kyc/${k.id}/document`, { responseType: 'blob' });
      w.location = URL.createObjectURL(data);
    } catch (e) { w.close(); alert(errMsg(e)); }
  };

  const review = async (k, next) => {
    let reason;
    if (next === 'rejected') { reason = prompt('Reason for rejection (shown to the host):'); if (!reason) return; }
    else if (!confirm(`Confirm that the document matches "${k.fullName}" (${DOCS[k.docType]} ending ${k.idLast4})?`)) return;
    try { await api.patch(`/admin/kyc/${k.id}`, { status: next, reason }); load(); } catch (e) { alert(errMsg(e)); }
  };

  return (
    <>
      <p className="muted">Open the document, check the name and ID type match what the host entered and that it looks genuine, then approve or reject. Every document view is logged.</p>
      <div className="filters">
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="">All</option><option>pending</option><option>approved</option><option>rejected</option>
        </select>
      </div>
      {error && <p className="error">{error}</p>}
      <table>
        <thead><tr><th>Submitted</th><th>Host</th><th>Document</th><th>Name on ID</th><th>Status</th><th /></tr></thead>
        <tbody>
          {rows.map((k) => (
            <tr key={k.id}>
              <td>{dt(k.submittedAt)}</td>
              <td>{k.userName || '-'}<div className="muted small">{k.userPhone}</div></td>
              <td>{DOCS[k.docType]} ending {k.idLast4}<div className="muted small">{k.mime}, {Math.round(k.size / 1024)} KB</div></td>
              <td>{k.fullName}</td>
              <td><Badge value={k.status} />{k.rejectionReason && <div className="small error">{k.rejectionReason}</div>}</td>
              <td className="actions">
                <button className="btn ghost" onClick={() => view(k)}>View document</button>
                {k.status === 'pending' && <><button className="btn" onClick={() => review(k, 'approved')}>Approve</button><button className="btn ghost" onClick={() => review(k, 'rejected')}>Reject</button></>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && !error && <p className="muted">No submissions.</p>}
      <Pager meta={meta} onPage={setPage} />
    </>
  );
}
