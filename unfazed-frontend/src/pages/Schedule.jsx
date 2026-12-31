
import { useEffect, useState } from 'react';
import api from '../api/axiosInstance';
import { Shell } from './Dashboard';
import './Schedule.css';

const DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

const DEFAULT_DURATIONS = [30, 45, 60, 90];

const EMPTY_AVAILABILITY = {
  weekly: [],
  overrides: [],
  blockedSlots: [],
  bufferMinutes: 0,
  durations: DEFAULT_DURATIONS
};

const EMPTY_BOOKING = {
  client_id: '',
  clientPackage_id: '',
  startsAt: '',
  duration: 60,
  type: 'Individual Therapy Session'
};

const EMPTY_OVERRIDE = {
  date: '',
  start: '',
  end: '',
  blocked: false
};

const EMPTY_BLOCKED_SLOT = {
  date: '',
  start: '',
  end: ''
};

function dateKey(value) {
  if (!value) return '';

  if (typeof value === 'string') {
    return value.slice(0, 10);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '';

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function timeToMinutes(value) {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) {
    return NaN;
  }

  const [hours, minutes] = value.split(':').map(Number);

  if (hours > 23 || minutes > 59) return NaN;

  return hours * 60 + minutes;
}

function formatDate(value) {
  if (!value) return 'Date unavailable';

  return new Date(value).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short'
  });
}

function getSessionEnd(start, duration) {
  return new Date(
    new Date(start).getTime() + Number(duration) * 60 * 1000
  );
}

function getResponseData(response) {
  return response?.data?.data ?? response?.data ?? {};
}

function getArray(response, key) {
  const data = getResponseData(response);

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];

  return [];
}

export default function Schedule() {
  const [sessions, setSessions] = useState([]);
  const [clients, setClients] = useState([]);
  const [availability, setAvailability] = useState(EMPTY_AVAILABILITY);

  const [booking, setBooking] = useState(EMPTY_BOOKING);
  const [clientPackages, setClientPackages] = useState([]);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [cancellingSessionId, setCancellingSessionId] = useState('');
  const [completingSessionId, setCompletingSessionId] = useState('');
  const [override, setOverride] = useState(EMPTY_OVERRIDE);
  const [blockedSlot, setBlockedSlot] = useState(EMPTY_BLOCKED_SLOT);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bookingSaving, setBookingSaving] = useState(false);

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');

    try {
      const [
        sessionResponse,
        clientResponse,
        availabilityResponse
      ] = await Promise.all([
        api.get('/sessions'),
        api.get('/clients'),
        api.get('/availability')
      ]);

      setSessions(getArray(sessionResponse, 'sessions'));
      setClients(getArray(clientResponse, 'clients'));

      const savedAvailability = getResponseData(
        availabilityResponse
      );

      setAvailability({
        ...EMPTY_AVAILABILITY,
        ...savedAvailability,
        weekly: Array.isArray(savedAvailability.weekly)
          ? savedAvailability.weekly
          : [],
        overrides: Array.isArray(savedAvailability.overrides)
          ? savedAvailability.overrides
          : [],
        blockedSlots: Array.isArray(savedAvailability.blockedSlots)
          ? savedAvailability.blockedSlots
          : [],
        durations:
          Array.isArray(savedAvailability.durations) &&
          savedAvailability.durations.length
            ? savedAvailability.durations.map(Number)
            : DEFAULT_DURATIONS
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not load schedule information. Please refresh the page.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;

    if (!booking.client_id) {
      setClientPackages([]);
      setBooking(previous => ({
        ...previous,
        clientPackage_id: ''
      }));

      return () => {
        active = false;
      };
    }

    const loadClientPackages = async () => {
      setPackagesLoading(true);

      try {
        const response = await api.get('/client-packages', {
          params: { client_id: booking.client_id }
        });

        if (active) {
          setClientPackages(getArray(response, 'clientPackages'));
        }
      } catch (err) {
        if (active) {
          setClientPackages([]);
          setError(
            err.response?.data?.message ||
            'Could not load this client’s available packages.'
          );
        }
      } finally {
        if (active) setPackagesLoading(false);
      }
    };

    loadClientPackages();

    return () => {
      active = false;
    };
  }, [booking.client_id]);

  useEffect(() => {
    loadData();
  }, []);

  // WEEKLY AVAILABILITY

  const updateWeekly = (day, field, value) => {
    setAvailability(previous => {
      const weekly = [...previous.weekly];

      const index = weekly.findIndex(
        item => Number(item.day) === day
      );

      if (index === -1) {
        weekly.push({
          day,
          start: '09:00',
          end: '17:00',
          [field]: value
        });
      } else {
        weekly[index] = {
          ...weekly[index],
          [field]: value
        };
      }

      return { ...previous, weekly };
    });
  };

  const toggleDay = day => {
    setAvailability(previous => {
      const weekly = [...previous.weekly];

      const index = weekly.findIndex(
        item => Number(item.day) === day
      );

      if (index === -1) {
        weekly.push({
          day,
          start: '09:00',
          end: '17:00'
        });
      } else {
        weekly.splice(index, 1);
      }

      return { ...previous, weekly };
    });
  };

  const saveAvailability = async () => {
    setSaving(true);
    setMessage('');
    setError('');

    try {
      for (const item of availability.weekly) {
        const start = timeToMinutes(item.start);
        const end = timeToMinutes(item.end);

        if (
          !Number.isFinite(start) ||
          !Number.isFinite(end) ||
          start >= end
        ) {
          setError(
            `Please enter valid working hours for ${DAYS[item.day]}.`
          );
          return;
        }
      }

      const durations = availability.durations
        .map(Number)
        .filter(value => Number.isFinite(value) && value > 0);

      if (durations.length === 0) {
        setError('Please select at least one session duration.');
        return;
      }

      await api.put('/availability', {
        weekly: availability.weekly,
        overrides: availability.overrides,
        blockedSlots: availability.blockedSlots,
        bufferMinutes: Math.max(
          0,
          Number(availability.bufferMinutes) || 0
        ),
        durations
      });

      setMessage('Availability saved successfully.');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not save availability. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  // SPECIAL DATE OVERRIDES

  const addOverride = () => {
    setMessage('');
    setError('');

    if (!override.date) {
      setError('Please select a date.');
      return;
    }

    if (override.date < dateKey(new Date())) {
      setError('You cannot add an override for a past date.');
      return;
    }

    const alreadyExists = availability.overrides.some(
      item => dateKey(item.date) === override.date
    );

    if (alreadyExists) {
      setError('An override already exists for this date.');
      return;
    }

    if (!override.blocked) {
      const start = timeToMinutes(override.start);
      const end = timeToMinutes(override.end);

      if (
        !Number.isFinite(start) ||
        !Number.isFinite(end) ||
        start >= end
      ) {
        setError('Please enter valid opening and closing times.');
        return;
      }
    }

    setAvailability(previous => ({
      ...previous,
      overrides: [
        ...previous.overrides,
        { ...override, date: override.date }
      ]
    }));

    setOverride(EMPTY_OVERRIDE);
    setMessage('Special date added. Save availability to apply it.');
  };

  const removeOverride = date => {
    setAvailability(previous => ({
      ...previous,
      overrides: previous.overrides.filter(
        item => dateKey(item.date) !== dateKey(date)
      )
    }));
  };

  // BLOCKED TIME SLOTS

  const addBlockedSlot = () => {
    setMessage('');
    setError('');

    if (!blockedSlot.date || !blockedSlot.start || !blockedSlot.end) {
      setError('Please enter a date, start time and end time.');
      return;
    }

    if (blockedSlot.date < dateKey(new Date())) {
      setError('You cannot block a past date.');
      return;
    }

    if (blockedSlot.start >= blockedSlot.end) {
      setError('Blocked slot end time must be after start time.');
      return;
    }

    const alreadyExists = availability.blockedSlots.some(
      item =>
        dateKey(item.date) === blockedSlot.date &&
        item.start === blockedSlot.start &&
        item.end === blockedSlot.end
    );

    if (alreadyExists) {
      setError('This blocked time slot already exists.');
      return;
    }

    setAvailability(previous => ({
      ...previous,
      blockedSlots: [
        ...previous.blockedSlots,
        { ...blockedSlot }
      ]
    }));

    setBlockedSlot(EMPTY_BLOCKED_SLOT);
    setMessage('Blocked slot added. Save availability to apply it.');
  };

  const removeBlockedSlot = (slotToRemove) => {
    setAvailability(previous => ({
      ...previous,
      blockedSlots: previous.blockedSlots.filter(
        item => !(
          dateKey(item.date) === dateKey(slotToRemove.date) &&
          item.start === slotToRemove.start &&
          item.end === slotToRemove.end
        )
      )
    }));

    setMessage('Blocked slot removed. Save availability to apply the change.');
  };

  // BOOKING VALIDATION

  const validateBooking = () => {
    if (!booking.client_id) {
      return 'Please select a client before booking.';
    }

    if (!booking.startsAt) {
      return 'Please select an appointment date and time.';
    }

    const start = new Date(booking.startsAt);
    const now = new Date();

    if (Number.isNaN(start.getTime())) {
      return 'Please enter a valid appointment date and time.';
    }

    if (start <= now) {
      const selectedDate = booking.startsAt.slice(0, 10);
      const today = dateKey(now);

      if (selectedDate === today) {
        return 'This time has already passed. Please select a future appointment time.';
      }

      return 'You have selected a past date. Please choose a future date.';
    }

    const selectedDate = booking.startsAt.slice(0, 10);
    const selectedTime = booking.startsAt.slice(11, 16);
    const selectedDay = start.getDay();

    const specialDate = availability.overrides.find(
      item => dateKey(item.date) === selectedDate
    );

    if (specialDate?.blocked) {
      return `The doctor is unavailable on ${selectedDate}. This date is marked as a holiday or closed day. Please choose another date.`;
    }

    const workingHours = specialDate
      ? specialDate
      : availability.weekly.find(
          item => Number(item.day) === selectedDay
        );

    if (!workingHours) {
      return `The doctor is unavailable on ${DAYS[selectedDay]} (${selectedDate}). The clinic is closed on this day. Please select another day.`;
    }

    const openingTime = timeToMinutes(workingHours.start);
    const closingTime = timeToMinutes(workingHours.end);
    const appointmentStart = timeToMinutes(selectedTime);
    const duration = Number(booking.duration);

    if (
      !Number.isFinite(openingTime) ||
      !Number.isFinite(closingTime) ||
      openingTime >= closingTime
    ) {
      return 'Working hours are not configured correctly for this date.';
    }

    if (!Number.isFinite(appointmentStart)) {
      return 'Please enter a valid appointment time.';
    }

    if (appointmentStart < openingTime) {
      return `The clinic opens at ${workingHours.start}. Please select a time at or after opening.`;
    }

    if (appointmentStart >= closingTime) {
      return `The clinic closes at ${workingHours.end}. Please select an earlier appointment time.`;
    }

    const allowedDurations = availability.durations?.length
      ? availability.durations.map(Number)
      : DEFAULT_DURATIONS;

    if (!allowedDurations.includes(duration)) {
      return 'Please select one of the available session durations.';
    }

    const appointmentEnd = appointmentStart + duration;

    if (appointmentEnd > closingTime) {
      return `This ${duration}-minute session would end after closing time (${workingHours.end}). Please select an earlier start time.`;
    }

    const candidateStart = start.getTime();
    const candidateEnd = getSessionEnd(start, duration).getTime();

    const bufferMinutes = Math.max(
      0,
      Number(availability.bufferMinutes) || 0
    );

    const bufferMilliseconds = bufferMinutes * 60 * 1000;

    const conflict = sessions.find(session => {
      if (
        ['cancelled', 'canceled'].includes(
          String(session.status || '').toLowerCase()
        )
      ) {
        return false;
      }

      const existingStart = new Date(session.startsAt).getTime();

      if (!Number.isFinite(existingStart)) return false;

      const existingDuration = Number(session.duration) || 60;
      const existingEnd =
        existingStart + existingDuration * 60 * 1000;

      const candidateStartWithBuffer =
        candidateStart - bufferMilliseconds;

      const candidateEndWithBuffer =
        candidateEnd + bufferMilliseconds;

      return (
        candidateStartWithBuffer < existingEnd &&
        candidateEndWithBuffer > existingStart
      );
    });

    if (conflict) {
      const existingEnd = getSessionEnd(
        conflict.startsAt,
        Number(conflict.duration) || 60
      );

      const existingStart = new Date(conflict.startsAt);

      const overlaps =
        candidateStart < existingEnd.getTime() &&
        candidateEnd > existingStart.getTime();

      if (overlaps) {
        return `This time is already booked (${formatDate(conflict.startsAt)}). Please select another appointment slot.`;
      }

      return `This appointment conflicts with the ${bufferMinutes}-minute buffer around another booking. Please select a time with enough gap between sessions.`;
    }

    return '';
  };

  // BOOK APPOINTMENT

  const bookAppointment = async event => {
    event.preventDefault();

    setMessage('');
    setError('');

    const validationError = validateBooking();

    if (validationError) {
      setError(validationError);
      return;
    }

    setBookingSaving(true);

    try {
      await api.post('/sessions', {
        client_id: booking.client_id,
        startsAt: booking.startsAt,
        duration: Number(booking.duration),
        type: booking.type,
        ...(booking.clientPackage_id
          ? { clientPackage_id: booking.clientPackage_id }
          : {})
      });

      setMessage(
        booking.clientPackage_id
          ? 'Appointment booked successfully using a package credit!'
          : 'Appointment booked successfully!'
      );
      setBooking(EMPTY_BOOKING);

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not book this appointment. Please check availability and try again.'
      );
    } finally {
      setBookingSaving(false);
    }
  };

  // CANCEL APPOINTMENT AND RESTORE PACKAGE CREDIT

  const cancelAppointment = async session => {
    const confirmed = window.confirm(
      'Are you sure you want to cancel this appointment? Any eligible package credit will be restored.'
    );

    if (!confirmed) return;

    setCancellingSessionId(session._id);
    setMessage('');
    setError('');

    try {
      const response = await api.patch(
        `/sessions/${session._id}/cancel`
      );

      const data = getResponseData(response);

      setMessage(
        data.creditRestored
          ? 'Appointment cancelled. The package credit has been restored.'
          : 'Appointment cancelled successfully.'
      );

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not cancel this appointment. Please try again.'
      );
    } finally {
      setCancellingSessionId('');
    }
  };


  // MARK A PAST APPOINTMENT AS COMPLETED

  const completeAppointment = async session => {
    const confirmed = window.confirm(
      'Mark this appointment as completed? The client will receive a follow-up email.'
    );

    if (!confirmed) return;

    setCompletingSessionId(session._id);
    setMessage('');
    setError('');

    try {
      const response = await api.patch(
        `/sessions/${session._id}/complete`
      );

      const data = getResponseData(response);

      setMessage(
        data.followUpEmailSent
          ? 'Appointment completed. Follow-up email sent to the client.'
          : 'Appointment completed, but the follow-up email could not be sent.'
      );

      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not complete this appointment. Please try again.'
      );
    } finally {
      setCompletingSessionId('');
    }
  };

  const retryFollowUpEmail = async session => {
    try {
      setCompletingSessionId(session._id);
      setError('');
      setMessage('');

      const response = await api.patch(
        `/sessions/${session._id}/retry-follow-up`
      );
      const data = getResponseData(response);

      setMessage(data.message || 'Follow-up email sent.');
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Could not retry the follow-up email.'
      );
    } finally {
      setCompletingSessionId('');
    }
  };

  // SESSION LISTS

  const activeSessions = sessions
    .filter(
      session =>
        !['cancelled', 'canceled'].includes(
          String(session.status || '').toLowerCase()
        )
    )
    .sort(
      (a, b) =>
        new Date(a.startsAt) - new Date(b.startsAt)
    );

  const upcomingSessions = activeSessions.filter(
    session => new Date(session.startsAt) >= new Date()
  );

  const pastSessions = activeSessions.filter(
    session => new Date(session.startsAt) < new Date()
  );

  const getClientName = clientId => {
    const actualClientId =
      clientId && typeof clientId === 'object'
        ? clientId._id
        : clientId;

    const client = clients.find(
      item => String(item._id) === String(actualClientId)
    );

    return (
      client?.name ||
      client?.fullName ||
      (typeof clientId === 'object' ? clientId?.name : '') ||
      'Client'
    );
  };

  // PAGE UI

  if (loading) {
    return (
      <Shell title="Schedule">
        <div className="page schedule-page">
          <p>Loading schedule...</p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="Schedule">
      <div className="page schedule-page">

        {message && (
          <div className="success-message" role="status">
            {message}
          </div>
        )}

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        <div className="schedule-sections-grid">

          {/* BOOK A SESSION */}

          <section className="card schedule-section">
            <h2>Book a Session</h2>

            <form onSubmit={bookAppointment}>
              <div className="booking-grid">

                <div className="form-group">
                  <label>Select Client</label>
                  <select
                    required
                    value={booking.client_id}
                    onChange={event =>
                      setBooking(previous => ({
                        ...previous,
                        client_id: event.target.value,
                        clientPackage_id: ''
                      }))
                    }
                  >
                    <option value="">Choose a client</option>

                    {clients.map(client => (
                      <option key={client._id} value={client._id}>
                        {client.name || client.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Package (Optional)</label>
                  <select
                    value={booking.clientPackage_id}
                    disabled={!booking.client_id || packagesLoading}
                    onChange={event =>
                      setBooking(previous => ({
                        ...previous,
                        clientPackage_id: event.target.value
                      }))
                    }
                  >
                    <option value="">
                      {packagesLoading
                        ? 'Loading packages...'
                        : 'Book without a package'}
                    </option>

                    {clientPackages.map(clientPackage => (
                      <option
                        key={clientPackage._id}
                        value={clientPackage._id}
                      >
                        {clientPackage.package_id?.name || 'Session Package'}
                        {' — '}
                        {clientPackage.remainingSessions} credit(s) remaining
                      </option>
                    ))}
                  </select>

                  {booking.clientPackage_id && (
                    <small>
                      One credit will be used for this appointment.
                    </small>
                  )}

                  {booking.client_id &&
                    !packagesLoading &&
                    clientPackages.length === 0 && (
                      <small>No active packages with available credits.</small>
                    )}
                </div>

                <div className="form-group">
                  <label>Appointment Date and Time</label>
                  <input
                    type="datetime-local"
                    required
                    value={booking.startsAt}
                    onChange={event =>
                      setBooking(previous => ({
                        ...previous,
                        startsAt: event.target.value
                      }))
                    }
                  />
                </div>

                <div className="form-group">
                  <label>Session Duration</label>
                  <select
                    value={booking.duration}
                    onChange={event =>
                      setBooking(previous => ({
                        ...previous,
                        duration: Number(event.target.value)
                      }))
                    }
                  >
                    {(availability.durations?.length
                      ? availability.durations
                      : DEFAULT_DURATIONS
                    ).map(duration => (
                      <option key={duration} value={duration}>
                        {duration} minutes
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Session Type</label>
                  <input
                    type="text"
                    value={booking.type}
                    onChange={event =>
                      setBooking(previous => ({
                        ...previous,
                        type: event.target.value
                      }))
                    }
                    placeholder="Individual Therapy Session"
                  />
                </div>

              </div>

              <div className="form-actions">
                <button
                  type="submit"
                  className="primary-button"
                  disabled={bookingSaving}
                >
                  {bookingSaving ? 'Booking...' : 'Book Appointment'}
                </button>
              </div>
            </form>
          </section>

          {/* SPECIAL DATES AND HOLIDAYS */}

          <section className="card schedule-section">
            <h2>Special Dates and Holidays</h2>

            <p>
              Block a date completely or set different working hours
              for a particular date.
            </p>

            <div className="booking-grid">

              <div className="form-group">
                <label>Date</label>
                <input
                  type="date"
                  min={dateKey(new Date())}
                  value={override.date}
                  onChange={event =>
                    setOverride(previous => ({
                      ...previous,
                      date: event.target.value
                    }))
                  }
                />
              </div>

              <div className="form-group">
                <label>Opening Time</label>
                <input
                  type="time"
                  disabled={override.blocked}
                  value={override.start}
                  onChange={event =>
                    setOverride(previous => ({
                      ...previous,
                      start: event.target.value
                    }))
                  }
                />
              </div>

              <div className="form-group">
                <label>Closing Time</label>
                <input
                  type="time"
                  disabled={override.blocked}
                  value={override.end}
                  onChange={event =>
                    setOverride(previous => ({
                      ...previous,
                      end: event.target.value
                    }))
                  }
                />
              </div>

            </div>

            <div className="form-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={override.blocked}
                  onChange={event =>
                    setOverride(previous => ({
                      ...previous,
                      blocked: event.target.checked
                    }))
                  }
                />
                Mark this date as closed / holiday
              </label>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={addOverride}
              >
                Add Special Date
              </button>
            </div>

            {availability.overrides.length > 0 && (
              <div className="override-list">
                <h3>Added Special Dates</h3>

                {availability.overrides.map(item => (
                  <div
                    className="override-row"
                    key={dateKey(item.date)}
                  >
                    <div>
                      <strong>{dateKey(item.date)}</strong>
                      <p>
                        {item.blocked
                          ? 'Closed / Holiday'
                          : `${item.start} - ${item.end}`}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="danger-button"
                      onClick={() => removeOverride(item.date)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="primary-button"
                onClick={saveAvailability}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Special Dates'}
              </button>
            </div>
          </section>

          {/* BLOCKED TIME SLOTS */}

          <section className="card schedule-section">
            <h2>Blocked Time Slots</h2>

            <p>
              Block specific time periods when you are unavailable.
              Clients cannot book appointments during these times.
            </p>

            <div className="booking-grid">
              <div className="form-group">
                <label>Date</label>
                <input
                  type="date"
                  min={dateKey(new Date())}
                  value={blockedSlot.date}
                  onChange={event =>
                    setBlockedSlot(previous => ({
                      ...previous,
                      date: event.target.value
                    }))
                  }
                />
              </div>

              <div className="form-group">
                <label>Start Time</label>
                <input
                  type="time"
                  value={blockedSlot.start}
                  onChange={event =>
                    setBlockedSlot(previous => ({
                      ...previous,
                      start: event.target.value
                    }))
                  }
                />
              </div>

              <div className="form-group">
                <label>End Time</label>
                <input
                  type="time"
                  value={blockedSlot.end}
                  onChange={event =>
                    setBlockedSlot(previous => ({
                      ...previous,
                      end: event.target.value
                    }))
                  }
                />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={addBlockedSlot}
              >
                Add Blocked Slot
              </button>
            </div>

            {availability.blockedSlots.length > 0 && (
              <div className="override-list">
                <h3>Added Blocked Slots</h3>

                {availability.blockedSlots.map((item, index) => (
                  <div
                    className="override-row"
                    key={`${dateKey(item.date)}-${item.start}-${item.end}-${index}`}
                  >
                    <div>
                      <strong>{dateKey(item.date)}</strong>
                      <p>{item.start} - {item.end}</p>
                    </div>

                    <button
                      type="button"
                      className="danger-button"
                      onClick={() => removeBlockedSlot(item)}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="form-actions">
              <button
                type="button"
                className="primary-button"
                onClick={saveAvailability}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Blocked Slots'}
              </button>
            </div>
          </section>

          {/* WEEKLY AVAILABILITY */}

          <section className="card schedule-section">
            <h2>Weekly Availability</h2>

            <p>
              Choose the days and hours when clients can book sessions.
            </p>

            <div className="availability-list">
              {DAYS.map((day, index) => {
                const item = availability.weekly.find(
                  entry => Number(entry.day) === index
                );

                const enabled = Boolean(item);

                return (
                  <div className="availability-row" key={day}>
                    <label className="availability-day">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleDay(index)}
                      />
                      <span>{day}</span>
                    </label>

                    {enabled ? (
                      <div className="availability-times">
                        <input
                          type="time"
                          value={item.start}
                          onChange={event =>
                            updateWeekly(
                              index,
                              'start',
                              event.target.value
                            )
                          }
                        />

                        <span>to</span>

                        <input
                          type="time"
                          value={item.end}
                          onChange={event =>
                            updateWeekly(
                              index,
                              'end',
                              event.target.value
                            )
                          }
                        />
                      </div>
                    ) : (
                      <span className="muted-text">Closed</span>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="form-group">
              <label>Buffer between appointments (minutes)</label>
              <input
                type="number"
                min="0"
                value={availability.bufferMinutes}
                onChange={event =>
                  setAvailability(previous => ({
                    ...previous,
                    bufferMinutes: Math.max(
                      0,
                      Number(event.target.value) || 0
                    )
                  }))
                }
              />

              <small>
                The required gap between appointments. For example,
                a 15-minute buffer means another appointment cannot
                be booked within 15 minutes of an existing session.
              </small>
            </div>

            <div className="form-group">
              <label>Allowed Session Durations</label>

              <div className="duration-options">
                {DEFAULT_DURATIONS.map(duration => (
                  <label key={duration}>
                    <input
                      type="checkbox"
                      checked={availability.durations
                        .map(Number)
                        .includes(duration)}
                      onChange={event => {
                        setAvailability(previous => {
                          const current = (
                            previous.durations || []
                          ).map(Number);

                          const updated = event.target.checked
                            ? [...current, duration]
                            : current.filter(
                                value => value !== duration
                              );

                          return {
                            ...previous,
                            durations: updated
                          };
                        });
                      }}
                    />

                    {duration} minutes
                  </label>
                ))}
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="primary-button"
                onClick={saveAvailability}
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Availability'}
              </button>
            </div>
          </section>

          {/* APPOINTMENTS */}

          <section className="card schedule-section">
            <h2>Appointments</h2>

            <div className="appointment-group">
              <h3>Upcoming Appointments</h3>

              {upcomingSessions.length === 0 ? (
                <p className="muted-text">
                  No upcoming appointments.
                </p>
              ) : (
                <div className="session-list">
                  {upcomingSessions.map(session => (
                    <div
                      className="session-row"
                      key={session._id}
                    >
                      <div>
                        <strong>
                          {getClientName(session.client_id)}
                        </strong>

                        <p>
                          {session.type || 'Therapy Session'}
                        </p>

                        {session.packageCreditUsed && (
                          <span className="package-credit-label">
                            <span className="package-credit-dot" />
                            Package credit used
                          </span>
                        )}
                      </div>

                      <div className="session-details">
                        <span>{formatDate(session.startsAt)}</span>
                        <span>{session.duration || 60} minutes</span>

                        {String(session.status || '').toLowerCase() === 'booked' && (
                          <button
                            type="button"
                            className="session-cancel-button"
                            disabled={cancellingSessionId === session._id}
                            onClick={() => cancelAppointment(session)}
                          >
                            {cancellingSessionId === session._id
                              ? 'Cancelling...'
                              : 'Cancel Appointment'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="appointment-group">
              <h3>Past Appointments</h3>

              {pastSessions.length === 0 ? (
                <p className="muted-text">
                  No past appointments.
                </p>
              ) : (
                <div className="session-list">
                  {pastSessions.map(session => (
                    <div
                      className="session-row"
                      key={session._id}
                    >
                      <div>
                        <strong>
                          {getClientName(session.client_id)}
                        </strong>

                        <p>
                          {session.type || 'Therapy Session'}
                        </p>

                        {session.packageCreditUsed && (
                          <span className="package-credit-label">
                            <span className="package-credit-dot" />
                            Package credit used
                          </span>
                        )}
                      </div>

                      <div className="session-details">
                        <span>{formatDate(session.startsAt)}</span>
                        <span>{session.duration || 60} minutes</span>

                        {String(session.status || '').toLowerCase() === 'completed' && (
                          <span className="session-completed-label">
                            Completed
                          </span>
                        )}

                        {String(session.status || '').toLowerCase() === 'completed' &&
                          session.followUpStatus === 'pending' && (
                          <button
                            type="button"
                            className="session-complete-button"
                            disabled={completingSessionId === session._id}
                            onClick={() => retryFollowUpEmail(session)}
                          >
                            {completingSessionId === session._id
                              ? 'Sending...'
                              : 'Retry Follow-up Email'}
                          </button>
                        )}

                        {String(session.status || '').toLowerCase() === 'booked' &&
                          new Date(session.startsAt).getTime() +
                            Number(session.duration || 60) * 60 * 1000 <= Date.now() && (
                          <button
                            type="button"
                            className="session-complete-button"
                            disabled={completingSessionId === session._id}
                            onClick={() => completeAppointment(session)}
                          >
                            {completingSessionId === session._id
                              ? 'Completing...'
                              : 'Mark as Completed'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

        </div>
      </div>
    </Shell>
  );
}
