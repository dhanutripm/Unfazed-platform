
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

const emptyPackageForm = {
  client_id: '',
  package_id: ''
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
  const [packages, setPackages] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [packageForm, setPackageForm] = useState(emptyPackageForm);
  const [demoForm, setDemoForm] = useState({
    client_id: '',
    package_id: '',
    outcome: 'success'
  });
  const [savingDemo, setSavingDemo] = useState(false);


  const [showForm, setShowForm] = useState(false);
  const [showPackageForm, setShowPackageForm] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingPackage, setSavingPackage] = useState(false);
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

      const [paymentResponse, clientResponse, packageResponse] =
        await Promise.all([
          api.get('/payments'),
          api.get('/clients'),
          api.get('/packages')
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

      const packageList = Array.isArray(packageResponse.data)
        ? packageResponse.data
        : packageResponse.data.packages || [];

      setPackages(packageList);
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

  // Record an offline package purchase. The backend calculates the price.
  const handlePackageSubmit = async event => {
    event.preventDefault();

    setError('');
    setMessage('');

    if (!packageForm.client_id || !packageForm.package_id) {
      setError('Please select a client and an active package.');
      return;
    }

    try {
      setSavingPackage(true);

      await api.post('/payments', {
        client_id: packageForm.client_id,
        purpose: 'package',
        package_id: packageForm.package_id
      });

      setPackageForm(emptyPackageForm);
      setShowPackageForm(false);

      setMessage(
        'Package payment recorded as pending. Mark it as paid after receiving the money to activate the package.'
      );

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not record the package payment.'
      );
    } finally {
      setSavingPackage(false);
    }
  };

  // Simulate a payment in the isolated development test database.
  const handleDemoPayment = async event => {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!demoForm.client_id || !demoForm.package_id) {
      setError('Select a client and package for the demo payment.');
      return;
    }

    const confirmed = window.confirm(
      `Run a DEMO ${demoForm.outcome.toUpperCase()} payment? No real money will be charged.`
    );

    if (!confirmed) return;

    try {
      setSavingDemo(true);

      const response = await api.post('/payments/demo', {
        client_id: demoForm.client_id,
        purpose: 'package',
        package_id: demoForm.package_id,
        outcome: demoForm.outcome
      });

      setMessage(response.data.message);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Demo payment could not be processed.'
      );
    } finally {
      setSavingDemo(false);
    }
  };

  // Re-run fulfilment to verify duplicate package activation is safe.
  const handleRetryDemoFulfilment = async paymentId => {
    try {
      setUpdatingPayment(paymentId);
      setError('');
      setMessage('');

      const response = await api.post(
        `/payments/demo/${paymentId}/retry-fulfilment`
      );

      setMessage(response.data.message);
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not retry demo fulfilment.'
      );
    } finally {
      setUpdatingPayment('');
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

  const handleRetryPaymentConfirmation = async paymentId => {
    try {
      setUpdatingPayment(paymentId);
      setError('');
      setMessage('');

      const response = await api.patch(
        `/payments/${paymentId}/retry-confirmation`
      );

      setMessage(
        response.data.message || 'Payment confirmation email sent.'
      );
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not retry the payment confirmation email.'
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

          <div className="payment-header-actions">
            <button
              className="payment-secondary-btn"
              onClick={() => {
                setError('');
                setMessage('');
                setShowForm(false);
                setShowPackageForm(previous => !previous);
              }}
            >
              {showPackageForm ? 'Close Package Form' : '+ Record Package Payment'}
            </button>

            <button
              className="payment-primary-btn"
              onClick={() => {
                setError('');
                setMessage('');
                setShowPackageForm(false);
                setShowForm(previous => !previous);
              }}
            >
              {showForm ? 'Cancel' : '+ Record Payment'}
            </button>
          </div>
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

        {showPackageForm && (
          <section className="payment-form-card">
            <div className="payment-section-heading">
              <h2>Record a Package Payment</h2>
              <p>
                Select a client and an active package. The package price
                and session credits are taken from your saved package.
                Credits activate only after you confirm receipt of payment.
              </p>
            </div>

            <form onSubmit={handlePackageSubmit}>
              <div className="payment-form-grid">
                <label>
                  Client
                  <select
                    value={packageForm.client_id}
                    onChange={event => setPackageForm(previous => ({
                      ...previous,
                      client_id: event.target.value
                    }))}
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
                  Active Package
                  <select
                    value={packageForm.package_id}
                    onChange={event => setPackageForm(previous => ({
                      ...previous,
                      package_id: event.target.value
                    }))}
                    required
                  >
                    <option value="">Select a package</option>
                    {packages
                      .filter(item => item.active)
                      .map(item => (
                        <option key={item._id} value={item._id}>
                          {item.name} — {item.sessions} sessions — {formatAmount(item.price)}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              {(() => {
                const selectedPackage = packages.find(
                  item => item._id === packageForm.package_id
                );

                if (!selectedPackage) return null;

                const fee = Number(
                  (Number(selectedPackage.price) * PLATFORM_FEE_PERCENTAGE / 100).toFixed(2)
                );

                return (
                  <div className="payment-breakdown">
                    <h3>Package Payment Breakdown</h3>
                    <div>
                      <span>Package</span>
                      <strong>{selectedPackage.name}</strong>
                    </div>
                    <div>
                      <span>Session Credits</span>
                      <strong>{selectedPackage.sessions}</strong>
                    </div>
                    <div>
                      <span>Validity</span>
                      <strong>{selectedPackage.validityDays} days</strong>
                    </div>
                    <div>
                      <span>Package Price</span>
                      <strong>{formatAmount(selectedPackage.price)}</strong>
                    </div>
                    <div>
                      <span>Platform Fee (5%)</span>
                      <strong>{formatAmount(fee)}</strong>
                    </div>
                    <div className="payment-total-row">
                      <span>Total Client Pays</span>
                      <strong>{formatAmount(Number(selectedPackage.price) + fee)}</strong>
                    </div>
                  </div>
                );
              })()}

              {packages.filter(item => item.active).length === 0 && (
                <p className="payment-empty-state">
                  No active packages are available. Create or reactivate a
                  package on the Packages page first.
                </p>
              )}

              <div className="payment-form-actions">
                <button
                  type="button"
                  className="payment-secondary-btn"
                  onClick={() => {
                    setShowPackageForm(false);
                    setPackageForm(emptyPackageForm);
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="payment-primary-btn"
                  disabled={
                    savingPackage ||
                    packages.filter(item => item.active).length === 0
                  }
                >
                  {savingPackage ? 'Recording...' : 'Record Package Payment'}
                </button>
              </div>
            </form>
          </section>
        )}

        {import.meta.env.DEV && (
        /* Isolated development payment simulator */
        <section className="payment-form-card demo-payment-card">
          <div className="payment-section-heading">
            <h2>DEMO PAYMENT — TEST MODE</h2>
            <p>
              Simulate package payments without charging real money.
              Demo transactions are isolated from your normal payment records.
            </p>
          </div>

          <div className="demo-payment-warning">
            DEMO ONLY · NO REAL MONEY · TEST DATABASE ONLY
          </div>

          <form onSubmit={handleDemoPayment}>
            <div className="payment-form-grid">
              <label>
                Client
                <select
                  value={demoForm.client_id}
                  onChange={event => setDemoForm(previous => ({
                    ...previous,
                    client_id: event.target.value
                  }))}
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
                Active Package
                <select
                  value={demoForm.package_id}
                  onChange={event => setDemoForm(previous => ({
                    ...previous,
                    package_id: event.target.value
                  }))}
                  required
                >
                  <option value="">Select a package</option>
                  {packages.filter(item => item.active).map(item => (
                    <option key={item._id} value={item._id}>
                      {item.name} — {item.sessions} sessions — {formatAmount(item.price)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Simulated Result
                <select
                  value={demoForm.outcome}
                  onChange={event => setDemoForm(previous => ({
                    ...previous,
                    outcome: event.target.value
                  }))}
                >
                  <option value="success">Successful payment</option>
                  <option value="failure">Failed payment</option>
                </select>
              </label>
            </div>

            <p className="demo-payment-note">
              Successful simulations activate the selected package.
              Failed simulations do not activate credits.
            </p>

            <div className="payment-form-actions">
              <button
                type="submit"
                className="payment-primary-btn"
                disabled={
                  savingDemo ||
                  !clients.length ||
                  !packages.some(item => item.active)
                }
              >
                {savingDemo ? 'Simulating...' : 'Run Demo Payment'}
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
                    <th>Payment Item</th>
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

                    const paymentItem =
                      payment.purpose === 'package'
                        ? payment.metadata?.packageSnapshot?.name || 'Package'
                        : payment.purpose === 'session'
                          ? 'Session'
                          : 'Manual payment';

                    return (
                      <tr key={payment._id}>

                        <td>{getClientName(payment)}</td>

                        <td>{formatDate(payment.createdAt)}</td>

                        <td>
                          <div>{paymentItem}</div>
                          {payment.gateway === 'demo' && (
                            <small className="demo-payment-row-label">
                              DEMO — NO REAL MONEY
                            </small>
                          )}
                          {payment.purpose === 'package' && (
                            <small>
                              {payment.metadata?.packageSnapshot?.sessions || '—'} sessions
                            </small>
                          )}
                          <div>{formatAmount(total - fee, payment.currency)}</div>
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
                            <div className="payment-action-stack">
                              <span className="payment-paid-label">
                                <span>✓</span> Paid
                              </span>
                              {payment.gateway === 'manual' &&
                                payment.paymentConfirmationStatus === 'pending' && (
                                  <button
                                    className="payment-invoice-btn"
                                    onClick={() => handleRetryPaymentConfirmation(payment._id)}
                                    disabled={updatingPayment === payment._id}
                                  >
                                    {updatingPayment === payment._id
                                      ? 'Sending...'
                                      : 'Retry Confirmation Email'}
                                  </button>
                                )}
                              {payment.gateway === 'demo' &&
                                payment.purpose === 'package' && (
                                  <button
                                    className="payment-invoice-btn"
                                    onClick={() => handleRetryDemoFulfilment(payment._id)}
                                    disabled={updatingPayment === payment._id}
                                  >
                                    {updatingPayment === payment._id
                                      ? 'Testing...'
                                      : 'Test Duplicate'}
                                  </button>
                                )}
                            </div>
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
