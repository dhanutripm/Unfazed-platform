
import { useEffect, useState } from 'react';
import api from '../api/axiosInstance';
import './ClientProfile.css';

const formatDate = value => {
  if (!value) return 'Not available';

  return new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
};

const formatDateTime = value => {
  if (!value) return 'Not available';

  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
};

const formatAmount = (amount, currency = 'INR') => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency
  }).format(Number(amount) || 0);
};

export default function ClientProfile({
  client,
  onClose,
  onEdit,
  onToggleStatus
}) {
  const [profileClient, setProfileClient] = useState(client);
  const [sessions, setSessions] = useState([]);
  const [payments, setPayments] = useState([]);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const loadProfileData = async () => {
      try {
        setLoading(true);
        setError('');

        const response = await api.get(
          `/clients/${client._id}/profile`
        );

        if (!active) return;

        const data = response.data || {};

        setProfileClient(data.client || client);
        setSessions(Array.isArray(data.sessions) ? data.sessions : []);
        setPayments(Array.isArray(data.payments) ? data.payments : []);
        setNotes(Array.isArray(data.notes) ? data.notes : []);
      } catch (err) {
        if (active) {
          setError(
            err.response?.data?.message ||
            'Could not load client information.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadProfileData();

    return () => {
      active = false;
    };
  }, [client._id]);

  const paidAmount = payments
    .filter(payment => payment.status === 'paid')
    .reduce((total, payment) => total + Number(payment.amount || 0), 0);

  const upcomingSessions = sessions.filter(session => {
    return (
      new Date(session.startsAt) >= new Date() &&
      session.status !== 'cancelled'
    );
  });

  const completedSessions = sessions.filter(
    session => session.status === 'completed'
  );

  return (
    <div className="client-profile-backdrop" onClick={onClose}>
      <section
        className="client-profile"
        onClick={event => event.stopPropagation()}
      >
        <header className="profile-header">
          <div className="profile-heading">
            <span className="eyebrow">CLIENT RECORD</span>

            <div className="profile-name-row">
              <span className="profile-avatar">
                {profileClient.name?.charAt(0)?.toUpperCase() || 'C'}
              </span>

              <div>
                <h2>{profileClient.name}</h2>
                <span
                  className={`client-status ${
                    (profileClient.status || 'active') === 'active'
                      ? 'is-active'
                      : 'is-inactive'
                  }`}
                >
                  {profileClient.status || 'active'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="client-close"
            onClick={onClose}
            aria-label="Close profile"
          >
            ×
          </button>
        </header>

        <div className="profile-actions">
          <button
            type="button"
            className="btn outline"
            onClick={() => onToggleStatus(client)}
          >
            Mark as {profileClient.status === 'inactive' ? 'active' : 'inactive'}
          </button>

          <button
            type="button"
            className="btn dark"
            onClick={() => onEdit(client)}
          >
            Edit client
          </button>
        </div>

        {error && <p className="profile-error">{error}</p>}

        {loading ? (
          <div className="profile-loading">
            Loading client records...
          </div>
        ) : (
          <>
            <section className="profile-section">
              <div className="profile-section-heading">
                <span className="eyebrow">OVERVIEW</span>
                <h3>Personal information</h3>
              </div>

              <div className="profile-info-grid">
                <div>
                  <small>EMAIL ADDRESS</small>
                  <strong>{profileClient.email || 'Not provided'}</strong>
                </div>

                <div>
                  <small>PHONE NUMBER</small>
                  <strong>{profileClient.phone || 'Not provided'}</strong>
                </div>

                <div>
                  <small>CLIENT SINCE</small>
                  <strong>{formatDate(profileClient.createdAt)}</strong>
                </div>

                <div>
                  <small>CLIENT STATUS</small>
                  <strong>{profileClient.status || 'active'}</strong>
                </div>
              </div>

              <div className="profile-tags">
                <small>TAGS</small>

                <div className="client-tags">
                  {profileClient.tags?.length
                    ? profileClient.tags.map((tag, index) => (
                        <span key={`${tag}-${index}`}>{tag}</span>
                      ))
                    : <span>No tags added</span>}
                </div>
              </div>
            </section>

            <section className="profile-summary-grid">
              <div className="profile-summary-card">
                <span>TOTAL SESSIONS</span>
                <strong>{sessions.length}</strong>
              </div>

              <div className="profile-summary-card">
                <span>COMPLETED SESSIONS</span>
                <strong>{completedSessions.length}</strong>
              </div>

              <div className="profile-summary-card">
                <span>UPCOMING SESSIONS</span>
                <strong>{upcomingSessions.length}</strong>
              </div>

              <div className="profile-summary-card">
                <span>PAID AMOUNT</span>
                <strong>{formatAmount(paidAmount)}</strong>
              </div>
            </section>

            <section className="profile-section">
              <div className="profile-section-heading">
                <span className="eyebrow">APPOINTMENTS</span>
                <h3>Session history</h3>
              </div>

              {sessions.length === 0 ? (
                <p className="profile-empty">
                  No sessions recorded for this client yet.
                </p>
              ) : (
                <div className="profile-record-list">
                  {[...sessions]
                    .sort(
                      (a, b) =>
                        new Date(b.startsAt) - new Date(a.startsAt)
                    )
                    .map(session => (
                      <article
                        className="profile-record"
                        key={session._id}
                      >
                        <div>
                          <strong>
                            {session.type || 'Therapy session'}
                          </strong>
                          <span>{formatDateTime(session.startsAt)}</span>
                          <small>
                            Duration: {session.duration || 60} minutes
                          </small>
                        </div>

                        <span className={`record-status ${session.status}`}>
                          {session.status || 'booked'}
                        </span>
                      </article>
                    ))}
                </div>
              )}
            </section>

            <section className="profile-section">
              <div className="profile-section-heading">
                <span className="eyebrow">TRANSACTIONS</span>
                <h3>Payment history</h3>
              </div>

              {payments.length === 0 ? (
                <p className="profile-empty">
                  No payment records found for this client.
                </p>
              ) : (
                <div className="profile-record-list">
                  {payments.map(payment => (
                    <article
                      className="profile-record"
                      key={payment._id}
                    >
                      <div>
                        <strong>
                          {formatAmount(payment.amount, payment.currency || 'INR')}
                        </strong>
                        <span>{formatDate(payment.createdAt)}</span>
                        <small>
                          {payment.gateway_transaction_id
                            ? `Transaction: ${payment.gateway_transaction_id}`
                            : 'No transaction reference'}
                        </small>
                      </div>

                      <span className={`record-status ${payment.status}`}>
                        {payment.status || 'pending'}
                      </span>
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section className="profile-section">
              <div className="profile-section-heading">
                <span className="eyebrow">THERAPY RECORDS</span>
                <h3>Clinical notes</h3>
              </div>

              {notes.length === 0 ? (
                <p className="profile-empty">
                  No clinical notes recorded for this client yet.
                </p>
              ) : (
                <div className="profile-record-list">
                  {[...notes]
                    .sort(
                      (a, b) =>
                        new Date(b.createdAt) - new Date(a.createdAt)
                    )
                    .map(note => (
                      <article
                        className="profile-note"
                        key={note._id}
                      >
                        <div className="profile-note-heading">
                          <span className={`note-type ${note.type}`}>
                            {note.type === 'shared'
                              ? 'Shared note'
                              : 'Private note'}
                          </span>

                          <small>{formatDateTime(note.createdAt)}</small>
                        </div>

                        <p>{note.content || 'No note content.'}</p>

                        {note.session_id && (
                          <small>
                            Linked to a session
                          </small>
                        )}
                      </article>
                    ))}
                </div>
              )}
            </section>

            <section className="profile-section">
              <div className="profile-section-heading">
                <span className="eyebrow">INTAKE</span>
                <h3>Intake information</h3>
              </div>

              {profileClient.intake &&
              Object.keys(profileClient.intake).length > 0 ? (
                <div className="profile-info-grid">
                  {Object.entries(profileClient.intake).map(([key, value]) => (
                    <div key={key}>
                      <small>
                        {key.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toUpperCase()}
                      </small>
                      <strong>
                        {typeof value === 'object'
                          ? JSON.stringify(value)
                          : String(value || 'Not provided')}
                      </strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="profile-empty">
                  Intake information has not been submitted yet.
                </p>
              )}

              <div className="profile-consent">
                <span>Digital consent</span>
                <strong>
                  {profileClient.consent?.accepted
                    ? `Accepted on ${formatDateTime(profileClient.consent.at)}`
                    : 'Not accepted'}
                </strong>
              </div>

              <div className="profile-consent-history">
                <h4>Consent audit history</h4>

                {profileClient.consentHistory?.length ? (
                  <div className="profile-record-list">
                    {profileClient.consentHistory
                      .slice()
                      .sort((a, b) =>
                        new Date(b.acceptedAt) - new Date(a.acceptedAt)
                      )
                      .map((record, index) => (
                        <article
                          className="profile-consent-record"
                          key={record._id || `${record.acceptedAt}-${index}`}
                        >
                          <div>
                            <strong>
                              {record.accepted
                                ? 'Consent accepted'
                                : 'Consent not accepted'}
                            </strong>
                            <small>
                              Recorded: {formatDateTime(record.acceptedAt)}
                            </small>
                            <small>
                              Version: {record.version || 'Not specified'}
                              {' · '}
                              Source: {record.source || 'Not specified'}
                            </small>
                          </div>

                          {record.consentText && (
                            <details>
                              <summary>View recorded consent wording</summary>
                              <p>{record.consentText}</p>
                            </details>
                          )}
                        </article>
                      ))}
                  </div>
                ) : (
                  <p className="profile-empty">
                    No consent audit records are available.
                  </p>
                )}
              </div>
            </section>
          </>
        )}
      </section>
    </div>
  );
}
