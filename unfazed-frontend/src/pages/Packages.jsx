import { useEffect, useState } from 'react';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import './Packages.css';

const emptyForm = {
  name: '',
  sessions: '5',
  price: '',
  validityDays: '90',
  description: ''
};

const formatPrice = value =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2
  }).format(Number(value || 0));

export default function Packages() {
  const [packages, setPackages] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadPackages = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await api.get('/packages');

      setPackages(
        Array.isArray(response.data)
          ? response.data
          : response.data?.packages || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not load packages.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPackages();
  }, []);

  const openCreate = () => {
    setForm(emptyForm);
    setEditingId(null);
    setError('');
    setMessage('');
    setShowForm(true);
  };

  const openEdit = item => {
    setForm({
      name: item.name || '',
      sessions: String(item.sessions ?? ''),
      price: String(item.price ?? ''),
      validityDays: String(item.validityDays ?? ''),
      description: item.description || ''
    });

    setEditingId(item._id);
    setError('');
    setMessage('');
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  };

  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  const handleSubmit = async event => {
    event.preventDefault();

    setError('');
    setMessage('');

    const sessions = Number(form.sessions);
    const price = Number(form.price);
    const validityDays = Number(form.validityDays);

    if (!form.name.trim() || form.name.trim().length < 2) {
      setError('Package name must contain at least 2 characters.');
      return;
    }

    if (!Number.isInteger(sessions) || sessions < 1 || sessions > 100) {
      setError('Sessions must be a whole number between 1 and 100.');
      return;
    }

    if (!Number.isFinite(price) || price <= 0) {
      setError('Enter a valid package price.');
      return;
    }

    if (
      !Number.isInteger(validityDays) ||
      validityDays < 1 ||
      validityDays > 3650
    ) {
      setError('Validity must be between 1 and 3650 whole days.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      sessions,
      price,
      validityDays,
      description: form.description.trim()
    };

    try {
      setSaving(true);

      if (editingId) {
        await api.patch(`/packages/${editingId}`, payload);
        setMessage('Package updated successfully.');
      } else {
        await api.post('/packages', payload);
        setMessage('Package created successfully.');
      }

      closeForm();
      await loadPackages();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not save package.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async item => {
    const nextActive = !item.active;

    const confirmed = window.confirm(
      nextActive
        ? `Reactivate "${item.name}" for future purchases?`
        : `Deactivate "${item.name}"? Existing client credits will remain valid.`
    );

    if (!confirmed) return;

    setError('');
    setMessage('');

    try {
      if (nextActive) {
        await api.patch(`/packages/${item._id}`, {
          active: true
        });
      } else {
        await api.patch(`/packages/${item._id}/deactivate`);
      }

      setMessage(
        nextActive
          ? 'Package reactivated.'
          : 'Package deactivated. Existing client credits remain valid.'
      );

      await loadPackages();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not update package status.'
      );
    }
  };

  const activeCount = packages.filter(item => item.active).length;

  return (
    <Shell>
      <main className="packages-page">
        <header className="packages-header">
          <div>
            <p className="packages-eyebrow">SERVICES & PRICING</p>
            <h1>Packages</h1>
            <p>
              Create session bundles and manage the offers available
              to your clients.
            </p>
          </div>

          <button
            className="packages-primary-btn"
            onClick={openCreate}
          >
            + Create Package
          </button>
        </header>

        {error && <div className="packages-alert error">{error}</div>}
        {message && <div className="packages-alert success">{message}</div>}

        <section className="packages-summary">
          <div>
            <span>Total packages</span>
            <strong>{packages.length}</strong>
          </div>
          <div>
            <span>Active packages</span>
            <strong>{activeCount}</strong>
          </div>
          <div>
            <span>Inactive packages</span>
            <strong>{packages.length - activeCount}</strong>
          </div>
        </section>

        {showForm && (
          <section className="packages-form-card">
            <div className="packages-section-heading">
              <div>
                <h2>{editingId ? 'Edit Package' : 'Create Package'}</h2>
                <p>Set the bundle details and its validity period.</p>
              </div>
              <button
                type="button"
                className="packages-text-btn"
                onClick={closeForm}
              >
                Close
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="packages-form-grid">
                <label>
                  Package name
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    minLength="2"
                    maxLength="100"
                    placeholder="e.g. Wellness Starter"
                    required
                  />
                </label>

                <label>
                  Number of sessions
                  <input
                    type="number"
                    name="sessions"
                    value={form.sessions}
                    onChange={handleChange}
                    min="1"
                    max="100"
                    step="1"
                    required
                  />
                </label>

                <label>
                  Package price
                  <input
                    type="number"
                    name="price"
                    value={form.price}
                    onChange={handleChange}
                    min="0.01"
                    step="0.01"
                    placeholder="Enter price"
                    required
                  />
                </label>

                <label>
                  Validity (days)
                  <input
                    type="number"
                    name="validityDays"
                    value={form.validityDays}
                    onChange={handleChange}
                    min="1"
                    max="3650"
                    step="1"
                    required
                  />
                </label>

                <label className="packages-description-field">
                  Description (optional)
                  <textarea
                    name="description"
                    value={form.description}
                    onChange={handleChange}
                    maxLength="1000"
                    rows="3"
                    placeholder="Describe what this package includes..."
                  />
                </label>
              </div>

              <div className="packages-form-actions">
                <button
                  type="button"
                  className="packages-secondary-btn"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="packages-primary-btn"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Create Package'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="packages-list-section">
          <div className="packages-section-heading">
            <div>
              <h2>Your Packages</h2>
              <p>Manage your available session bundles.</p>
            </div>
          </div>

          {loading ? (
            <p className="packages-empty">Loading packages...</p>
          ) : packages.length === 0 ? (
            <div className="packages-empty">
              <h3>No packages created yet</h3>
              <p>Create your first package to offer session bundles.</p>
              <button className="packages-primary-btn" onClick={openCreate}>
                Create your first package
              </button>
            </div>
          ) : (
            <div className="packages-grid">
              {packages.map(item => (
                <article className="package-card" key={item._id}>
                  <div className="package-card-top">
                    <span className={`package-status ${item.active ? 'active' : 'inactive'}`}>
                      {item.active ? 'Active' : 'Inactive'}
                    </span>
                    <span className="package-session-count">
                      {item.sessions} sessions
                    </span>
                  </div>

                  <h3>{item.name}</h3>

                  {item.description && (
                    <p className="package-description">
                      {item.description}
                    </p>
                  )}

                  <strong className="package-price">
                    {formatPrice(item.price)}
                  </strong>

                  <p className="package-validity">
                    Valid for {item.validityDays} days after purchase
                  </p>

                  <div className="package-card-actions">
                    <button
                      className="packages-secondary-btn"
                      onClick={() => openEdit(item)}
                    >
                      Edit
                    </button>
                    <button
                      className={item.active
                        ? 'packages-danger-btn'
                        : 'packages-secondary-btn'}
                      onClick={() => handleStatus(item)}
                    >
                      {item.active ? 'Deactivate' : 'Reactivate'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>
    </Shell>
  );
}
