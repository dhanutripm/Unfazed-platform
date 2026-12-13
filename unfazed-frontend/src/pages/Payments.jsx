
import { useEffect, useMemo, useState } from 'react';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import './Payments.css';

const PLATFORM_FEE_PERCENTAGE = 5;

const emptyForm = {
  client_id: '',
  amount: '',
  currency: 'INR'
};

const getId = value =>
  typeof value === 'object' && value !== null ? value._id : value;

const formatAmount = (amount, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency
  }).format(Number(amount || 0));

const formatDate = value => {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
};

export default function Payments() {
  const [payments, setPayments] = useState([]);
  const [clients, setClients] = useState([]);
  const [form, setForm] = useState(emptyForm);

  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingPayment, setUpdatingPayment] = useState('');

  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  // Automatic payment calculations
  const sessionAmount = Number(form.amount) || 0;

  const platformFee = Number(
    (sessionAmount * PLATFORM_FEE_PERCENTAGE / 100).toFixed(2)
  );

  const totalAmount = Number(
    (sessionAmount + platformFee).toFixed(2)
  );

  // Load payments and clients
  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const [paymentResponse, clientResponse] = await Promise.all([
        api.get('/payments'),
        api.get('/clients')
      ]);

      setPayments(
        Array.isArray(paymentResponse.data)
          ? paymentResponse.data
          : paymentResponse.data.payments || []
      );

      setClients(
        Array.isArray(clientResponse.data)
          ? clientResponse.data
          : clientResponse.data.clients || []
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to load payment information.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Get client name
  const getClientName = payment => {
    const clientId = getId(payment.client_id);

    const client = clients.find(
      item => item._id === clientId
    );

    return (
      payment.client_id?.name ||
      client?.name ||
      'Unknown client'
    );
  };

  // Search and filter payments
  const filteredPayments = useMemo(() => {
    return payments.filter(payment => {
      const matchesSearch = getClientName(payment)
        .toLowerCase()
        .includes(search.toLowerCase());

      const status = (payment.status || 'pending').toLowerCase();

      const matchesStatus =
        statusFilter === 'all' ||
        status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [payments, clients, search, statusFilter]);

  // Revenue calculations: only paid payments
  const totalRevenue = payments
    .filter(payment =>
      (payment.status || '').toLowerCase() === 'paid'
    )
    .reduce(
      (sum, payment) =>
        sum + Number(
          payment.net_amount ?? payment.amount ?? 0
        ),
      0
    );

  const pendingAmount = payments
    .filter(payment =>
      (payment.status || '').toLowerCase() === 'pending'
    )
    .reduce(
      (sum, payment) =>
        sum + Number(payment.amount || 0),
      0
    );

  // Form input handling
  const handleChange = event => {
    const { name, value } = event.target;

    setForm(previous => ({
      ...previous,
      [name]: value
    }));
  };

  // Record payment
  const handleSubmit = async event => {
    event.preventDefault();

    setError('');
    setMessage('');

    const amount = Number(form.amount);

    if (!form.client_id) {
      setError('Please select a client.');
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a valid session amount.');
      return;
    }

    try {
      setSaving(true);

      await api.post('/payments', {
        client_id: form.client_id,
        amount,
        currency: form.currency
      });

      setForm(emptyForm);
      setShowForm(false);

      setMessage('Payment recorded successfully.');

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not record the payment.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Mark payment as paid
  const handleMarkPaid = async paymentId => {
    const confirmed = window.confirm(
      'Has the client successfully paid this amount?'
    );

    if (!confirmed) return;

    try {
      setUpdatingPayment(paymentId);
      setError('');
      setMessage('');

      await api.patch(
        `/payments/${paymentId}/mark-paid`
      );

      setStatusFilter('paid');
      setMessage('Payment successfully marked as paid.');

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not update payment status.'
      );
    } finally {
      setUpdatingPayment('');
    }
  };

  // Download invoice
  const handleInvoice = async payment => {
    try {
      setError('');

      const response = await api.get(
        `/payments/${payment._id}/invoice`,
        { responseType: 'blob' }
      );

      const contentType =
        response.headers['content-type'] || 'application/pdf';

      const blob = new Blob(
        [response.data],
        { type: contentType }
      );

      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = `invoice-${payment._id}.pdf`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to generate the invoice.'
      );
    }
  };

  return (
    <Shell>
      <div className="payments-page">

        <div className="payments-header">
          <div>
            <p className="payments-eyebrow">
              FINANCIAL OVERVIEW
            </p>

            <h1>Payments</h1>

            <p>
              Manage client payments and keep track of your revenue.
            </p>
          </div>

          <button
            className="payment-primary-btn"
            onClick={() => {
              setError('');
              setMessage('');
              setShowForm(previous => !previous);
            }}
          >
            {showForm ? 'Cancel' : '+ Record Payment'}
          </button>
        </div>

        {error && (
          <div className="payment-alert error">
            {error}
          </div>
        )}

        {message && (
          <div className="payment-alert success">
            {message}
          </div>
        )}

        {/* Statistics */}
        <div className="payment-stats">

          <div className="payment-stat-card">
            <span>Total Payments</span>
            <strong>{payments.length}</strong>
            <small>All recorded transactions</small>
          </div>

          <div className="payment-stat-card">
            <span>Collected Revenue</span>
            <strong>{formatAmount(totalRevenue)}</strong>
            <small>Therapist net amount from paid payments</small>
          </div>

          <div className="payment-stat-card">
            <span>Pending Amount</span>
            <strong>{formatAmount(pendingAmount)}</strong>
            <small>Awaiting payment</small>
          </div>

        </div>

        {/* Record Payment Form */}
        {showForm && (
          <section className="payment-form-card">

            <div className="payment-section-heading">
              <h2>Record a Payment</h2>

              <p>
                Enter the session amount. Unfazed automatically
                calculates its 5% platform fee.
              </p>
            </div>

            <form onSubmit={handleSubmit}>

              <div className="payment-form-grid">

                <label>
                  Client

                  <select
                    name="client_id"
                    value={form.client_id}
                    onChange={handleChange}
                    required
                  >
                    <option value="">Select a client</option>

                    {clients.map(client => (
                      <option key={client._id} value={client._id}>
                        {client.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Session Amount

                  <input
                    type="number"
                    name="amount"
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={handleChange}
                    placeholder="Enter session amount"
                    required
                  />
                </label>

                <label>
                  Platform Fee (5%)

                  <input
                    type="text"
                    value={formatAmount(platformFee, form.currency)}
                    readOnly
                  />
                </label>

                <label>
                  Total Client Pays

                  <input
                    type="text"
                    value={formatAmount(totalAmount, form.currency)}
                    readOnly
                  />
                </label>

                <label>
                  Currency

                  <select
                    name="currency"
                    value={form.currency}
                    onChange={handleChange}
                  >
                    <option value="INR">INR — Indian Rupee</option>
                    <option value="USD">USD — US Dollar</option>
                  </select>
                </label>

              </div>

              <div className="payment-breakdown">

                <h3>Payment Breakdown</h3>

                <div>
                  <span>Session Amount</span>
                  <strong>
                    {formatAmount(sessionAmount, form.currency)}
                  </strong>
                </div>

                <div>
                  <span>Unfazed Platform Fee (5%)</span>
                  <strong>
                    {formatAmount(platformFee, form.currency)}
                  </strong>
                </div>

                <div className="payment-total-row">
                  <span>Total Client Pays</span>
                  <strong>
                    {formatAmount(totalAmount, form.currency)}
                  </strong>
                </div>

                <div>
                  <span>Therapist Receives</span>
                  <strong>
                    {formatAmount(sessionAmount, form.currency)}
                  </strong>
                </div>

              </div>

              <div className="payment-form-actions">

                <button
                  type="button"
                  className="payment-secondary-btn"
                  onClick={() => {
                    setShowForm(false);
                    setForm(emptyForm);
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="payment-primary-btn"
                  disabled={saving}
                >
                  {saving ? 'Saving...' : 'Save Payment'}
                </button>

              </div>
            </form>
          </section>
        )}

        {/* Payment History */}
        <section className="payment-history-card">

          <div className="payment-section-heading">
            <h2>Payment History</h2>

            <p>
              Review and manage your recorded transactions.
            </p>
          </div>

          {/* Filters */}
          <div className="payment-filters">

            <input
              type="search"
              placeholder="Search by client name..."
              value={search}
              onChange={event => setSearch(event.target.value)}
            />

            <select
              value={statusFilter}
              onChange={event => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
            </select>

          </div>

          {/* Table */}
          {loading ? (
            <p className="payment-empty-state">
              Loading payments...
            </p>
          ) : filteredPayments.length === 0 ? (
            <div className="payment-empty-state">
              <h3>No payments found</h3>

              <p>
                Recorded client payments will appear here.
              </p>
            </div>
          ) : (
            <div className="payment-table-wrapper">

              <table className="payment-table">

                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Date</th>
                    <th>Session Amount</th>
                    <th>Platform Fee</th>
                    <th>Total Client Pays</th>
                    <th>Therapist Receives</th>
                    <th>Status</th>
                    <th>Action</th>
                    <th>Invoice</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredPayments.map(payment => {
                    const fee = Number(payment.platform_fee || 0);
                    const total = Number(payment.amount || 0);

                    const net = Number(
                      payment.net_amount ?? total - fee
                    );

                    const status = (
                      payment.status || 'pending'
                    ).toLowerCase();

                    return (
                      <tr key={payment._id}>

                        <td>{getClientName(payment)}</td>

                        <td>{formatDate(payment.createdAt)}</td>

                        <td>
                          {formatAmount(total - fee, payment.currency)}
                        </td>

                        <td>
                          {formatAmount(fee, payment.currency)}
                        </td>

                        <td>
                          {formatAmount(total, payment.currency)}
                        </td>

                        <td>
                          {formatAmount(net, payment.currency)}
                        </td>

                        <td>
                          <span className={`payment-status ${status}`}>
                            {status}
                          </span>
                        </td>

                        <td>
                          {status === 'pending' ? (
                            <button
                              className="payment-mark-paid-btn"
                              onClick={() => handleMarkPaid(payment._id)}
                              disabled={updatingPayment === payment._id}
                            >
                              {updatingPayment === payment._id
                                ? 'Updating...'
                                : 'Mark as Paid'}
                            </button>
                          ) : status === 'paid' ? (
                            <span className="payment-paid-label">
                              <span>✓</span> Paid
                            </span>
                          ) : (
                            <span>—</span>
                          )}
                        </td>

                        <td>
                          <button
                            className="payment-invoice-btn"
                            onClick={() => handleInvoice(payment)}
                          >
                            Download
                          </button>
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>
          )}

        </section>
      </div>
    </Shell>
  );
}
