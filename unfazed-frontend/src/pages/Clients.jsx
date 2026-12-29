
import { useEffect, useMemo, useState } from 'react';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import ClientProfile from './ClientProfile';
import './Clients.css';

const emptyForm = {
  name: '',
  email: '',
  phone: '',
  status: 'active',
  tags: ''
};

export default function Clients() {
  const [clients, setClients] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [selectedClient, setSelectedClient] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [sortBy, setSortBy] = useState(() => {
    const savedSort = localStorage.getItem('unfazed_clients_sort_preference');
    const validOptions = ['recent', 'name-asc', 'name-desc', 'last-session'];

    return validOptions.includes(savedSort) ? savedSort : 'recent';
  });

  useEffect(() => {
    localStorage.setItem('unfazed_clients_sort_preference', sortBy);
  }, [sortBy]);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generatingId, setGeneratingId] = useState(null);
  const [intakeLink, setIntakeLink] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadClients = async () => {
    try {
      setLoading(true);

      const response = await api.get('/clients');

      setClients(
        Array.isArray(response.data)
          ? response.data
          : response.data?.clients || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not load clients. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClients();
  }, []);

  const availableTags = useMemo(() => {
    return [...new Set(
      clients.flatMap(client => client.tags || []).filter(Boolean)
    )].sort((a, b) => a.localeCompare(b));
  }, [clients]);

  const filteredClients = useMemo(() => {
    const result = clients.filter(client => {
      const searchText = search.trim().toLowerCase();

      const matchesSearch =
        !searchText ||
        client.name?.toLowerCase().includes(searchText) ||
        client.email?.toLowerCase().includes(searchText) ||
        client.phone?.toLowerCase().includes(searchText);

      const matchesStatus =
        filter === 'all' ||
        (client.status || 'active') === filter;

      const matchesTag =
        tagFilter === 'all' ||
        client.tags?.includes(tagFilter);

      return matchesSearch && matchesStatus && matchesTag;
    });

    return result.sort((a, b) => {
      if (sortBy === 'name-asc') {
        return (a.name || '').localeCompare(b.name || '');
      }

      if (sortBy === 'name-desc') {
        return (b.name || '').localeCompare(a.name || '');
      }

      if (sortBy === 'last-session') {
        const aDate = a.lastSessionAt
          ? new Date(a.lastSessionAt).getTime()
          : 0;
        const bDate = b.lastSessionAt
          ? new Date(b.lastSessionAt).getTime()
          : 0;
        return bDate - aDate;
      }

      return new Date(b.createdAt || 0) -
        new Date(a.createdAt || 0);
    });
  }, [clients, search, filter, tagFilter, sortBy]);

  const activeCount = clients.filter(
    client => (client.status || 'active') === 'active'
  ).length;

  const inactiveCount = clients.length - activeCount;

  const openAddForm = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
    setMessage('');
    setIntakeLink('');
    setShowForm(true);
    setSelectedClient(null);
  };

  const openEditForm = client => {
    setForm({
      name: client.name || '',
      email: client.email || '',
      phone: client.phone || '',
      status: client.status || 'active',
      tags: (client.tags || []).join(', ')
    });

    setEditingId(client._id);
    setSelectedClient(null);
    setError('');
    setMessage('');
    setIntakeLink('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
    setError('');
  };

  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]:
        name === 'phone'
          ? value.replace(/\D/g, '').slice(0, 10)
          : value
    }));
  };

  const handleSubmit = async event => {
    event.preventDefault();

    setSaving(true);
    setError('');
    setMessage('');

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      status: form.status,
      tags: form.tags
        .split(',')
        .map(tag => tag.trim())
        .filter(Boolean)
    };

    try {
      if (editingId) {
        await api.patch(`/clients/${editingId}`, payload);
        setMessage('Client details updated successfully.');
      } else {
        await api.post('/clients', payload);
        setMessage('Client added successfully.');
      }

      await loadClients();
      closeForm();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not save client details. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async client => {
    const nextStatus =
      (client.status || 'active') === 'active'
        ? 'inactive'
        : 'active';

    try {
      await api.patch(`/clients/${client._id}`, {
        status: nextStatus
      });

      setClients(previous =>
        previous.map(item =>
          item._id === client._id
            ? { ...item, status: nextStatus }
            : item
        )
      );

      setSelectedClient(previous =>
        previous?._id === client._id
          ? { ...previous, status: nextStatus }
          : previous
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not update client status.'
      );
    }
  };

  // Generate a secure intake link for a client
  const generateIntakeLink = async client => {
    try {
      setGeneratingId(client._id);
      setError('');
      setMessage('');
      setIntakeLink('');

      const response = await api.post(
        `/clients/${client._id}/intake-link`
      );

      const token = response.data?.token;

      if (!token) {
        throw new Error('The server did not return an intake token.');
      }

      const link = `${window.location.origin}/intake/${token}`;

      setIntakeLink(link);
      setMessage(
        `Intake link generated for ${client.name}.`
      );

      // Copy link automatically when clipboard access is available
      try {
        await navigator.clipboard.writeText(link);
        setMessage(
          `Intake link generated and copied for ${client.name}.`
        );
      } catch {
        setMessage(
          'Intake link generated. Copy it using the link displayed below.'
        );
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'Could not generate the intake link.'
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const copyIntakeLink = async () => {
    try {
      await navigator.clipboard.writeText(intakeLink);
      setMessage('Intake link copied successfully.');
    } catch {
      setMessage(
        'Please select and copy the intake link manually.'
      );
    }
  };

  // Individual client profile
  if (selectedClient) {
    return (
      <Shell title="Client Profile">
        <ClientProfile
          client={selectedClient}
          onClose={() => setSelectedClient(null)}
          onEdit={openEditForm}
          onToggleStatus={changeStatus}
        />
      </Shell>
    );
  }

  return (
    <Shell title="Clients">
      <div className="clients-page">

        <section className="clients-intro">
          <div>
            <span className="eyebrow">YOUR PRACTICE, YOUR PEOPLE</span>
            <h2>Client directory</h2>
            <p>
              Keep your client information organised in one place.
            </p>
          </div>

          <button
            className="btn dark"
            type="button"
            onClick={openAddForm}
          >
            + Add client
          </button>
        </section>

        <section className="client-stats">
          <div className="client-stat-card">
            <span>TOTAL CLIENTS</span>
            <strong>{clients.length}</strong>
            <small>All registered clients</small>
          </div>

          <div className="client-stat-card">
            <span>ACTIVE CLIENTS</span>
            <strong>{activeCount}</strong>
            <small>Currently active</small>
          </div>

          <div className="client-stat-card">
            <span>INACTIVE CLIENTS</span>
            <strong>{inactiveCount}</strong>
            <small>Not currently active</small>
          </div>
        </section>

        {showForm && (
          <section className="panel client-form-panel">
            <div className="client-section-heading">
              <div>
                <span className="eyebrow">
                  {editingId ? 'UPDATE INFORMATION' : 'NEW CLIENT'}
                </span>
                <h2>{editingId ? 'Edit client' : 'Add a client'}</h2>
              </div>

              <button
                type="button"
                className="client-close"
                onClick={closeForm}
                aria-label="Close form"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="client-form-grid">
                <label>
                  Client name *
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    placeholder="Enter full name"
                    required
                  />
                </label>

                <label>
                  Email address
                  <input
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    placeholder="client@example.com"
                  />
                </label>

                <label>
                  Phone number
                  <input
                    name="phone"
                    type="tel"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Enter 10-digit phone number"
                    maxLength={10}
                    inputMode="numeric"
                    pattern="[0-9]{10}"
                  />
                </label>

                <label>
                  Client status
                  <select
                    name="status"
                    value={form.status}
                    onChange={handleChange}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </label>

                <label className="client-full-field">
                  Tags
                  <input
                    name="tags"
                    value={form.tags}
                    onChange={handleChange}
                    placeholder="Anxiety, Follow-up, Individual"
                  />
                  <small>Separate multiple tags with commas.</small>
                </label>
              </div>

              {error && <p className="error">{error}</p>}

              <div className="client-form-actions">
                <button
                  type="button"
                  className="btn outline"
                  onClick={closeForm}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="btn dark"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save changes'
                      : 'Add client'}
                </button>
              </div>
            </form>
          </section>
        )}

        {message && (
          <p className="client-success-message">{message}</p>
        )}

        {error && !showForm && (
          <p className="error">{error}</p>
        )}

        {intakeLink && (
          <section className="panel" style={{ padding: '20px', marginBottom: '20px' }}>
            <span className="eyebrow">CLIENT INTAKE</span>
            <h3>Intake link ready to share</h3>
            <p>
              Share this link with your client to complete their intake form
              and digital consent.
            </p>

            <input
              type="text"
              value={intakeLink}
              readOnly
              onFocus={event => event.target.select()}
              style={{
                width: '100%',
                padding: '12px',
                margin: '10px 0',
                borderRadius: '8px',
                border: '1px solid #d8d8d8'
              }}
            />

            <div className="client-form-actions">
              <button
                type="button"
                className="btn dark"
                onClick={copyIntakeLink}
              >
                Copy intake link
              </button>

              <button
                type="button"
                className="btn outline"
                onClick={() => setIntakeLink('')}
              >
                Close
              </button>
            </div>
          </section>
        )}

        <section className="panel client-directory-panel">
          <div className="client-directory-heading">
            <div>
              <span className="eyebrow">CLIENT RECORDS</span>
              <h2>All clients</h2>
            </div>

            <span className="client-result-count">
              {filteredClients.length} shown
            </span>
          </div>

          <div className="client-toolbar">
            <div className="client-search">
              <span>⌕</span>
              <input
                type="search"
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search by name, email or phone"
              />
            </div>

            <select
              className="client-filter"
              value={filter}
              onChange={event => setFilter(event.target.value)}
              aria-label="Filter clients by status"
            >
              <option value="all">All clients</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>

            <select
              className="client-filter"
              value={tagFilter}
              onChange={event => setTagFilter(event.target.value)}
              aria-label="Filter clients by tag"
            >
              <option value="all">All tags</option>
              {availableTags.map(tag => (
                <option key={tag} value={tag}>{tag}</option>
              ))}
            </select>

            <select
              className="client-filter"
              value={sortBy}
              onChange={event => setSortBy(event.target.value)}
              aria-label="Sort clients"
            >
              <option value="recent">Recently added</option>
              <option value="name-asc">Name: A to Z</option>
              <option value="name-desc">Name: Z to A</option>
              <option value="last-session">Latest session</option>
            </select>
          </div>

          {loading ? (
            <div className="client-empty-state">
              Loading your clients...
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="client-empty-state">
              <span>✳</span>
              <h3>
                {clients.length === 0
                  ? 'Your client list starts here.'
                  : 'No matching clients found.'}
              </h3>
              <p>
                {clients.length === 0
                  ? 'Add your first client to start organising your practice.'
                  : 'Try changing your search or status filter.'}
              </p>

              {clients.length === 0 && (
                <button
                  className="btn outline"
                  type="button"
                  onClick={openAddForm}
                >
                  + Add your first client
                </button>
              )}
            </div>
          ) : (
            <div className="client-table-wrapper">
              <table className="client-table">
                <thead>
                  <tr>
                    <th>CLIENT</th>
                    <th>CONTACT</th>
                    <th>LAST SESSION</th>
                    <th>TAGS</th>
                    <th>STATUS</th>
                    <th>INTAKE</th>
                    <th>ACTIONS</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredClients.map(client => (
                    <tr key={client._id}>
                      <td>
                        <button
                          type="button"
                          className="client-name-button"
                          onClick={() => setSelectedClient(client)}
                        >
                          <span className="client-avatar">
                            {client.name?.charAt(0)?.toUpperCase() || 'C'}
                          </span>

                          <span>
                            <strong>{client.name}</strong>
                            <small>
                              Added{' '}
                              {client.createdAt
                                ? new Date(client.createdAt).toLocaleDateString('en-IN')
                                : 'recently'}
                            </small>
                          </span>
                        </button>
                      </td>

                      <td>
                        <span className="client-contact">
                          {client.email || 'No email'}
                        </span>
                        <small className="client-phone">
                          {client.phone || 'No phone number'}
                        </small>
                      </td>

                      <td>
                        <span className="client-last-session">
                          {client.lastSessionAt
                            ? new Date(client.lastSessionAt).toLocaleDateString(
                                'en-IN',
                                { day: 'numeric', month: 'short', year: 'numeric' }
                              )
                            : 'No sessions yet'}
                        </span>
                      </td>

                      <td>
                        <div className="client-tags">
                          {client.tags?.length
                            ? client.tags.map((tag, index) => (
                                <span key={`${tag}-${index}`}>{tag}</span>
                              ))
                            : <small>No tags</small>}
                        </div>
                      </td>

                      <td>
                        <span
                          className={`client-status ${
                            (client.status || 'active') === 'active'
                              ? 'is-active'
                              : 'is-inactive'
                          }`}
                        >
                          {client.status || 'active'}
                        </span>
                      </td>

                      <td>
                        {client.intakeSubmittedAt ? (
                          <span className="client-status is-active">
                            Completed
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="client-actions"
                            disabled={generatingId === client._id}
                            onClick={() => generateIntakeLink(client)}
                          >
                            {generatingId === client._id
                              ? 'Generating...'
                              : 'Generate link'}
                          </button>
                        )}
                      </td>

                      <td>
                        <div className="client-actions">
                          <button
                            type="button"
                            onClick={() => setSelectedClient(client)}
                          >
                            View
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditForm(client)}
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </Shell>
  );
}
