import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errMsg } from '../../api/client.js';
import { Badge } from '../../components/Table.jsx';
import { dt } from '../../lib.js';

const DOCS = { aadhaar: 'Aadhaar card', pan: 'PAN card', driving_license: 'Driving licence', voter_id: 'Voter ID', passport: 'Passport' };

export default function Verify() {
  const [info, setInfo] = useState(null);
  const [f, setF] = useState({ docType: 'pan', fullName: '', idLast4: '' });
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.get('/kyc/me').then((r) => setInfo(r.data.data)).catch((e) => setError(errMsg(e))), []);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault(); setError('');
    if (!file) return setError('Choose a photo or PDF of your ID');
    const fd = new FormData();
    fd.append('docType', f.docType); fd.append('fullName', f.fullName); fd.append('idLast4', f.idLast4); fd.append('document', file);
    setBusy(true);
    try { const { data } = await api.post('/kyc', fd); setInfo(data.data); setFile(null); } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  if (!info) return error ? <p className="error">{error}</p> : <p className="muted">Loading...</p>;
  const s = info.submission;
  const canSubmit = ['none', 'rejected'].includes(info.status);

  return (
    <div className="card narrow wide">
      <h2>Verify your identity</h2>
      <p className="muted">Hosts must submit a valid government ID before a parking space can go live. This protects guests and other hosts.</p>
      <p>Status: <Badge value={info.status === 'none' ? 'not submitted' : info.status} /></p>

      {info.status === 'verified' && <><p className="ok">Your ID is verified. Your listings can be approved and go live.</p><Link className="btn" to="/host/listings/new">Add a parking space</Link></>}
      {info.status === 'pending' && s && <p>Submitted on {dt(s.submittedAt)} ({DOCS[s.docType]} ending {s.idLast4}). An admin will review it soon. You can already create listings, but they go live only after your ID is verified.</p>}
      {info.status === 'rejected' && s && <p className="error">Your last submission was rejected: {s.rejectionReason}. Please upload it again.</p>}

      {canSubmit && (
        <form onSubmit={submit}>
          {error && <p className="error">{error}</p>}
          <label>ID type
            <select value={f.docType} onChange={(e) => setF({ ...f, docType: e.target.value })}>{Object.entries(DOCS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </label>
          <label>Full name (exactly as on the ID)<input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} required minLength={2} /></label>
          <label>Last 4 characters of the ID number<input value={f.idLast4} onChange={(e) => setF({ ...f, idLast4: e.target.value })} required maxLength={4} minLength={4} placeholder="e.g. 4321" /></label>
          <label>Photo or PDF of the ID (JPG, PNG, WebP or PDF, max 3 MB)
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setFile(e.target.files[0] || null)} required />
          </label>
          <p className="muted small">Privacy: we never ask for the full ID number. For Aadhaar, upload a masked copy. Your document is stored privately and only platform admins can view it; every view is logged.</p>
          <button className="btn" disabled={busy}>{busy ? 'Uploading...' : 'Submit for verification'}</button>
        </form>
      )}
    </div>
  );
}
