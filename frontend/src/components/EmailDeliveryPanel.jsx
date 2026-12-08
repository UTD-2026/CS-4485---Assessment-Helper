import { useEffect, useState } from 'react';
import { api } from '../api/client.js';

// Committee status panel: automatic workflow events send emails, not this component.
export default function EmailDeliveryPanel() {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Poll only the protected status endpoint; stop updates when the panel is unmounted.
  useEffect(() => {
    let active = true;
    const load = async () => {
      try { const result = await api.emailStatus(); if (active) { setStatus(result.data); setError(''); } }
      catch (e) { if (active) setError(e.message); }
    };
    load();
    const timer = setInterval(load, 10000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  // Check reachability and configuration without sending an email or validating credentials with Brevo.
  const check = async () => {
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api.emailStatus();
      setStatus(result.data);
      setMessage(`Backend reached at ${new Date().toLocaleTimeString()}. ${result.data.ready ? 'Email settings are complete. Emails are sent automatically when workflow notifications are created.' : 'Email is disabled or settings are incomplete.'}`);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  };

  return <section className="card section-gap-lg">
    <h3>Email notifications</h3>
    <p>Copies of new inbox notifications go only to your test inbox.</p>
    <p>{status ? `${status.ready ? 'Ready' : status.enabled ? 'Setup incomplete' : 'Disabled'}${status.destination ? ` · ${status.destination}` : ''}` : 'Checking email settings…'}</p>
    {status?.missing.length > 0 && <p className="muted">Fill in backend settings: {status.missing.join(', ')}</p>}
    <div className="row">
      <button className="btn btn-secondary" disabled={busy} onClick={() => check()}>{busy ? 'Working…' : 'Check connection'}</button>
    </div>
    {message && <p role="status">{message}</p>}
    {error && <p role="alert">{error}</p>}
    {status?.records.length > 0 && <>
      <p className="muted">Accepted means Brevo accepted the request. Confirm delivery in your email inbox or Brevo logs. Status refreshes every 10 seconds.</p>
      <ul>{status.records.map(record => <li key={record._id}>
        {new Date(record.created_at).toLocaleString()} — {record.email_delivery.status}
        {record.email_delivery.error && `: ${record.email_delivery.error}`}
      </li>)}</ul>
    </>}
  </section>;
}
