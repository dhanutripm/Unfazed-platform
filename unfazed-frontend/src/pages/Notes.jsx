
import { useEffect, useMemo, useState } from 'react';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import './Notes.css';

const emptyForm = {
  client_id: '',
  session_id: '',
  type: 'private',
  format: 'SOAP',
  content: ''
};

const getId = value =>
  typeof value === 'object' && value !== null
    ? value._id
    : value;

const formatDate = value => {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export default function Notes() {
  const [clients, setClients] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [notes, setNotes] = useState([]);

  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Load clients, sessions and notes
  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const [clientResponse, sessionResponse, noteResponse] =
        await Promise.all([
          api.get('/clients'),
          api.get('/sessions'),
          api.get('/notes')
        ]);

      setClients(
        Array.isArray(clientResponse.data)
          ? clientResponse.data
          : clientResponse.data.clients || []
      );

      setSessions(
        Array.isArray(sessionResponse.data)
          ? sessionResponse.data
          : sessionResponse.data.sessions || []
      );

      setNotes(
        Array.isArray(noteResponse.data)
          ? noteResponse.data
          : noteResponse.data.notes || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load clinical documentation.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Get client name
  const getClientName = note => {
    const clientId = getId(note.client_id);

    const client = clients.find(
      item => item._id === clientId
    );

    return (
      note.client_id?.name ||
      client?.name ||
      'Unknown client'
    );
  };

  // Sessions belonging to selected client
  const clientSessions = useMemo(() => {
    if (!form.client_id) return [];

    return sessions.filter(
      session => getId(session.client_id) === form.client_id
    );
  }, [sessions, form.client_id]);

  // Filter notes
  const filteredNotes = useMemo(() => {
    return notes.filter(note => {
      const matchesSearch = getClientName(note)
        .toLowerCase()
        .includes(search.toLowerCase());

      const matchesType =
        typeFilter === 'all' ||
        (note.type || 'private') === typeFilter;

      return matchesSearch && matchesType;
    });
  }, [notes, clients, search, typeFilter]);

  // Handle form changes
  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value,
      ...(name === 'client_id' ? { session_id: '' } : {})
    }));
  };

  // Save clinical note
  const handleSubmit = async event => {
    event.preventDefault();

    setError('');
    setMessage('');

    if (!form.client_id) {
      setError('Please select a client.');
      return;
    }

    if (!form.content.trim()) {
      setError('Please enter the clinical note content.');
      return;
    }

    try {
      setSaving(true);

      const payload = {
        client_id: form.client_id,
        type: form.type,
        format: form.format,
        content: form.content.trim()
      };

      if (form.session_id) {
        payload.session_id = form.session_id;
      }

      await api.post('/notes', payload);

      setForm(emptyForm);
      setShowForm(false);
      setMessage('Clinical note saved successfully.');

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not save the clinical note.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Shell>
      <div className="notes-page">

        {/* Header */}
        <div className="notes-header">
          <div>
            <p className="notes-eyebrow">
              CLINICAL DOCUMENTATION
            </p>

            <h1>Clinical Notes</h1>

            <p>
              Create, organise and manage your client session notes.
            </p>
          </div>

          <button
            className="notes-primary-btn"
            onClick={() => {
              setError('');
              setMessage('');
              setShowForm(previous => !previous);
            }}
          >
            {showForm ? 'Cancel' : '+ New Note'}
          </button>
        </div>

        {/* Alerts */}
        {error && (
          <div className="notes-alert error">
            {error}
          </div>
        )}

        {message && (
          <div className="notes-alert success">
            {message}
          </div>
        )}

        {/* Statistics */}
        <div className="notes-stats">

          <div className="notes-stat-card">
            <span>Total Notes</span>
            <strong>{notes.length}</strong>
            <small>All saved clinical notes</small>
          </div>

          <div className="notes-stat-card">
            <span>Private Notes</span>
            <strong>
              {notes.filter(note => note.type === 'private').length}
            </strong>
            <small>Visible only to the therapist</small>
          </div>

          <div className="notes-stat-card">
            <span>Shared Notes</span>
            <strong>
              {notes.filter(note => note.type === 'shared').length}
            </strong>
            <small>Shared with clients</small>
          </div>

        </div>

        {/* Create Note Form */}
        {showForm && (
          <section className="notes-form-card">

            <div className="notes-section-heading">
              <h2>Create Clinical Note</h2>
              <p>
                Add documentation for an individual client.
              </p>
            </div>

            <form onSubmit={handleSubmit}>

              <div className="notes-form-grid">

                <label>
                  Select Client

                  <select
                    name="client_id"
                    value={form.client_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Choose a client</option>

                    {clients.map(client => (
                      <option
                        key={client._id}
                        value={client._id}
                      >
                        {client.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Link to Session (Optional)

                  <select
                    name="session_id"
                    value={form.session_id}
                    onChange={handleChange}
                    disabled={!form.client_id}
                  >
                    <option value="">No session selected</option>

                    {clientSessions.map(session => (
                      <option
                        key={session._id}
                        value={session._id}
                      >
                        {formatDate(session.startsAt)}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Note Visibility

                  <select
                    name="type"
                    value={form.type}
                    onChange={handleChange}
                  >
                    <option value="private">
                      Private — Therapist only
                    </option>

                    <option value="shared">
                      Shared — Client can view
                    </option>
                  </select>
                </label>

                <label>
                  Note Format

                  <select
                    name="format"
                    value={form.format}
                    onChange={handleChange}
                  >
                    <option value="freeform">Freeform</option>
                    <option value="SOAP">SOAP</option>
                    <option value="DAP">DAP</option>
                  </select>
                </label>

              </div>

              <label className="notes-content-label">
                Clinical Note Content

                <textarea
                  name="content"
                  value={form.content}
                  onChange={handleChange}
                  placeholder={
                    form.format === 'SOAP'
                      ? 'Subjective:\n\nObjective:\n\nAssessment:\n\nPlan:'
                      : form.format === 'DAP'
                        ? 'Data:\n\nAssessment:\n\nPlan:'
                        : 'Write your clinical note here...'
                  }
                  rows="9"
                  required
                />
              </label>

              {form.type === 'shared' && (
                <p className="notes-sharing-info">
                  This note will be visible through the client's
                  shared-notes page.
                </p>
              )}

              <div className="notes-form-actions">

                <button
                  type="button"
                  className="notes-secondary-btn"
                  onClick={() => {
                    setShowForm(false);
                    setForm(emptyForm);
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="notes-primary-btn"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Note'}
                </button>

              </div>

            </form>
          </section>
        )}

        {/* Notes History */}
        <section className="notes-history-card">

          <div className="notes-section-heading">
            <h2>Notes History</h2>
            <p>
              Review your previously saved clinical documentation.
            </p>
          </div>

          <div className="notes-filters">

            <input
              type="search"
              placeholder="Search by client name..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <select
              value={typeFilter}
              onChange={event => setTypeFilter(event.target.value)}
            >
              <option value="all">All notes</option>
              <option value="private">Private notes</option>
              <option value="shared">Shared notes</option>
            </select>

          </div>

          {loading ? (
            <div className="notes-empty-state">
              Loading clinical notes...
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="notes-empty-state">
              <h3>No clinical notes found</h3>
              <p>
                Your saved client notes will appear here.
              </p>
            </div>
          ) : (
            <div className="notes-list">

              {filteredNotes.map(note => (
                <article
                  className="notes-item"
                  key={note._id}
                >

                  <div className="notes-item-header">

                    <div>
                      <h3>{getClientName(note)}</h3>

                      <p>
                        {formatDate(note.createdAt)}
                      </p>
                    </div>

                    <span
                      className={`notes-visibility ${note.type}`}
                    >
                      {note.type === 'shared'
                        ? 'Shared'
                        : 'Private'}
                    </span>

                  </div>

                  <div className="notes-item-meta">
                    <span>
                      Format: {note.format || 'Freeform'}
                    </span>

                    {note.session_id && (
                      <span>Session linked</span>
                    )}
                  </div>

                  <p className="notes-item-content">
                    {note.content}
                  </p>

                </article>
              ))}

            </div>
          )}

        </section>

      </div>
    </Shell>
  );
}
