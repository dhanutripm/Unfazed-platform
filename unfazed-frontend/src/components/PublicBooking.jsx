import { useEffect, useMemo, useState } from 'react';
import api from '../api/axiosInstance';

function addDays(dateString, days) {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function getDateInTimezone(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getWeekday(dateString) {
  return new Date(`${dateString}T00:00:00.000Z`).getUTCDay();
}

function getMinutes(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

// Converts a therapist-local date and time into a UTC timestamp.
function localDateTimeToUTC(dateString, timeString, timeZone) {
  const [year, month, day] = dateString.split('-').map(Number);
  const [hours, minutes] = timeString.split(':').map(Number);

  const desiredUTC = Date.UTC(year, month - 1, day, hours, minutes);
  let guess = desiredUTC;

  for (let i = 0; i < 4; i += 1) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(guess));

    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));

    const representedUTC = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute)
    );

    const difference = desiredUTC - representedUTC;

    if (difference === 0) break;
    guess += difference;
  }

  const result = new Date(guess);

  const check = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(result);

  const values = Object.fromEntries(check.map((part) => [part.type, part.value]));

  if (
    Number(values.year) !== year ||
    Number(values.month) !== month ||
    Number(values.day) !== day ||
    Number(values.hour) !== hours ||
    Number(values.minute) !== minutes
  ) {
    throw new Error('This local appointment time is not valid because of a timezone change. Please choose another slot.');
  }

  return result.toISOString();
}

function formatTimeForTimezone(isoDate, timeZone) {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(isoDate));
}

function formatDateLabel(dateString, timeZone) {
  const date = new Date(`${dateString}T12:00:00.000Z`);

  return new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function getOverrideDate(override) {
  if (!override?.date) return '';
  return String(override.date).slice(0, 10);
}

export default function PublicBooking({ slug }) {
  const [availability, setAvailability] = useState(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedDuration, setSelectedDuration] = useState(60);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    consent: false,
  });

  const clientTimezone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  useEffect(() => {
    let cancelled = false;

    async function loadAvailability() {
      setLoading(true);
      setError('');

      try {
        // Start with a range that covers today's date across global timezones.
        const utcToday = new Date().toISOString().slice(0, 10);
        const initialFrom = addDays(utcToday, -1);
        const initialTo = addDays(utcToday, 43);

        let response = await api.get(
          `/therapists/public/${slug}/availability`,
          { params: { from: initialFrom, to: initialTo } }
        );

        const timezone = response.data.timezone || 'Asia/Kolkata';
        const therapistToday = getDateInTimezone(timezone);

        // Re-fetch using the therapist's actual local date range.
        if (therapistToday !== initialFrom) {
          response = await api.get(
            `/therapists/public/${slug}/availability`,
            {
              params: {
                from: therapistToday,
                to: addDays(therapistToday, 44),
              },
            }
          );
        }

        if (cancelled) return;

        const data = response.data;
        setAvailability(data);
        setSelectedDate(getDateInTimezone(data.timezone || 'Asia/Kolkata'));
        setSelectedDuration(data.durations?.includes(60) ? 60 : data.durations?.[0] || 30);
      } catch (err) {
        if (!cancelled) {
          setError(
            err.response?.data?.message ||
            'Unable to load appointment availability. Please try again.'
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadAvailability();

    return () => {
      cancelled = true;
    };
  }, [slug]);

  const availableSlots = useMemo(() => {
    if (!availability || !selectedDate) return [];

    const timezone = availability.timezone || 'Asia/Kolkata';
    const override = availability.overrides?.find(
      (item) => getOverrideDate(item) === selectedDate
    );

    if (override?.blocked) return [];

    const weekday = getWeekday(selectedDate);

    const workingPeriods = override
      ? [{ start: override.start, end: override.end }]
      : (availability.weekly || [])
          .filter((item) => Number(item.day) === weekday)
          .map((item) => ({ start: item.start, end: item.end }));

    const validPeriods = workingPeriods.filter(
      (period) => period.start && period.end
    );

    if (!validPeriods.length) return [];

    const duration = Number(selectedDuration);
    const buffer = Number(availability.bufferMinutes || 0);

    const blocked = (availability.blockedSlots || [])
      .filter((item) => getOverrideDate(item) === selectedDate)
      .map((item) => ({
        start: getMinutes(item.start),
        end: getMinutes(item.end),
      }));

    const booked = (availability.bookedSessions || []).map((session) => {
      const start = new Date(session.startsAt).getTime();
      const end = start + Number(session.duration) * 60 * 1000;

      return { start, end };
    });

    const slots = [];

    validPeriods.forEach((period) => {
      const opening = getMinutes(period.start);
      const closing = getMinutes(period.end);

      for (
        let start = opening;
        start + duration <= closing;
        start += 15
      ) {
        const end = start + duration;

        const overlapsBlocked = blocked.some(
          (item) => start < item.end && end > item.start
        );

        if (overlapsBlocked) continue;

        let startsAt;

        try {
          startsAt = localDateTimeToUTC(
            selectedDate,
            formatMinutes(start),
            timezone
          );
        } catch {
          continue;
        }

        const startTimestamp = new Date(startsAt).getTime();
        const endTimestamp = startTimestamp + duration * 60 * 1000;

        const overlapsBooked = booked.some(
          (session) =>
            startTimestamp < session.end + buffer * 60 * 1000 &&
            endTimestamp + buffer * 60 * 1000 > session.start
        );

        if (overlapsBooked) continue;

        // Do not offer appointments that have already started.
        if (startTimestamp <= Date.now()) continue;

        if (!slots.some((slot) => slot.startsAt === startsAt)) {
          slots.push({
            time: formatMinutes(start),
            startsAt,
            therapistTime: formatTimeForTimezone(startsAt, timezone),
            clientTime: formatTimeForTimezone(startsAt, clientTimezone),
          });
        }
      }
    });

    return slots.sort(
      (a, b) => new Date(a.startsAt) - new Date(b.startsAt)
    );
  }, [availability, selectedDate, selectedDuration, clientTimezone]);

  function updateForm(event) {
    const { name, value, checked, type } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }));
  }

  async function submitBooking(event) {
    event.preventDefault();
    setError('');
    setMessage('');

    if (!selectedSlot) {
      setError('Please select an appointment time.');
      return;
    }

    setSubmitting(true);

    try {
      const response = await api.post(
        `/therapists/public/${slug}/book`,
        {
          ...form,
          startsAt: selectedSlot,
          duration: Number(selectedDuration),
        }
      );

      setMessage(
        response.data?.message ||
        'Your appointment has been booked successfully.'
      );

      setSelectedSlot('');

      // Refresh availability so the newly booked slot disappears.
      const from = selectedDate;
      const to = addDays(selectedDate, 44);

      const refreshed = await api.get(
        `/therapists/public/${slug}/availability`,
        { params: { from, to } }
      );

      setAvailability(refreshed.data);
      setForm({
        name: '',
        email: '',
        phone: '',
        consent: false,
      });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        'Unable to complete the booking. Please choose another slot and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <section className="public-booking section" id="book-appointment">
        <h2>Book an Appointment</h2>
        <p>Loading available appointment times…</p>
      </section>
    );
  }

  if (!availability) {
    return (
      <section className="public-booking section" id="book-appointment">
        <h2>Book an Appointment</h2>
        <p className="booking-error">{error}</p>
      </section>
    );
  }

  const timezone = availability.timezone || 'Asia/Kolkata';
  const today = getDateInTimezone(timezone);
  const lastDate = addDays(today, 44);

  return (
    <section className="public-booking section" id="book-appointment">
      <h2>Book an Appointment</h2>
      <p>
        Choose a date, session duration and available time. Appointment
        times are shown in the therapist's timezone and your local timezone.
      </p>

      <div className="booking-timezone-info">
        <span>Therapist timezone: <strong>{timezone}</strong></span>
        <span>Your timezone: <strong>{clientTimezone}</strong></span>
      </div>

      <div className="booking-grid public-booking-grid">
        <label>
          Select date
          <input
            type="date"
            min={today}
            max={lastDate}
            value={selectedDate}
            onChange={(event) => {
              setSelectedDate(event.target.value);
              setSelectedSlot('');
              setMessage('');
              setError('');
            }}
          />
        </label>

        <label>
          Session duration
          <select
            value={selectedDuration}
            onChange={(event) => {
              setSelectedDuration(Number(event.target.value));
              setSelectedSlot('');
            }}
          >
            {(availability.durations || [30, 45, 60, 90]).map((duration) => (
              <option key={duration} value={duration}>
                {duration} minutes
              </option>
            ))}
          </select>
        </label>
      </div>

      {selectedDate && (
        <div className="public-slot-section">
          <h3>{formatDateLabel(selectedDate, timezone)}</h3>

          {availableSlots.length === 0 ? (
            <p className="booking-no-slots">
              No available appointments on this date. Please select another date.
            </p>
          ) : (
            <div className="public-slot-grid">
              {availableSlots.map((slot) => (
                <button
                  key={slot.startsAt}
                  type="button"
                  className={
                    selectedSlot === slot.startsAt
                      ? 'public-slot selected'
                      : 'public-slot'
                  }
                  onClick={() => {
                    setSelectedSlot(slot.startsAt);
                    setError('');
                    setMessage('');
                  }}
                >
                  <strong>{slot.therapistTime}</strong>
                  <small>Your time: {slot.clientTime}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedSlot && (
        <div className="selected-appointment">
          <strong>Selected appointment</strong>
          <p>
            {formatDateLabel(selectedDate, timezone)} at{' '}
            {formatTimeForTimezone(selectedSlot, timezone)}
          </p>
          <p>
            {selectedDuration}-minute session · {timezone}
          </p>
        </div>
      )}

      <form className="public-booking-form" onSubmit={submitBooking}>
        <h3>Your details</h3>

        <div className="booking-grid">
          <label>
            Full name
            <input
              name="name"
              type="text"
              value={form.name}
              onChange={updateForm}
              minLength={2}
              maxLength={100}
              required
              placeholder="Enter your name"
            />
          </label>

          <label>
            Email address
            <input
              name="email"
              type="email"
              value={form.email}
              onChange={updateForm}
              maxLength={254}
              required
              placeholder="you@example.com"
            />
          </label>

          <label>
            Phone number (optional)
            <input
              name="phone"
              type="tel"
              value={form.phone}
              onChange={updateForm}
              maxLength={10}
              pattern="[0-9]{10}"
              placeholder="10-digit mobile number"
            />
          </label>
        </div>

        <label className="public-booking-consent">
          <input
            name="consent"
            type="checkbox"
            checked={form.consent}
            onChange={updateForm}
            required
          />
          <span>
            I agree to share these details with the therapist for appointment
            booking and communication.
          </span>
        </label>

        {error && <p className="booking-error">{error}</p>}
        {message && <p className="booking-success">{message}</p>}

        <div className="booking-actions">
          <button type="submit" disabled={submitting || !selectedSlot}>
            {submitting ? 'Booking…' : 'Confirm Appointment'}
          </button>
        </div>
      </form>
    </section>
  );
}
