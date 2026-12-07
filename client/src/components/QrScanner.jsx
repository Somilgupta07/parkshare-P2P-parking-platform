import { Html5Qrcode } from 'html5-qrcode';
import { useEffect, useState } from 'react';

// Opens the camera and reads a booking QR code. Needs HTTPS (or localhost) and camera permission.
export default function QrScanner({ onScan }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    const scanner = new Html5Qrcode('qr-reader');
    let done = false;
    const stop = () => (scanner.isScanning ? scanner.stop().catch(() => {}) : Promise.resolve());

    scanner.start({ facingMode: 'environment' }, { fps: 10, qrbox: 220 },
      (text) => { if (done) return; done = true; stop().then(() => { setOpen(false); onScan(text); }); },
      () => {})
      .catch(() => { setError('Could not open the camera. Allow camera access, or type the code instead.'); setOpen(false); });

    return () => { done = true; stop(); };
  }, [open]); // eslint-disable-line

  return (
    <div>
      {open ? <div id="qr-reader" style={{ maxWidth: 320 }} /> : null}
      <button type="button" className="btn ghost" onClick={() => { setError(''); setOpen(!open); }}>{open ? 'Close camera' : 'Scan QR with camera'}</button>
      {error && <p className="error small">{error}</p>}
    </div>
  );
}
