
import mongoose from 'mongoose';
import { createHash, randomBytes } from 'node:crypto';

import Client from '../models/Client.js';
import Session from '../models/Session.js';
import SessionNote from '../models/SessionNote.js';
import Availability from '../models/Availability.js';
import Payment from '../models/Payment.js';
import Package from '../models/Package.js';
import Lead from '../models/Lead.js';

import { notify } from '../services/notificationService.js';
import { createInvoice } from '../services/invoiceService.js';
import {
  assertCanAddClient,
  getSubscriptionDetails
} from '../services/entitlementService.js';

import SubscriptionTierConfig from '../models/SubscriptionTierConfig.js';


const DEFAULT_TIME_ZONE = 'Asia/Kolkata';

function getLocalDateParts(date, timeZone = DEFAULT_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);

  const result = {};

  parts.forEach(part => {
    result[part.type] = part.value;
  });

  return {
    date: `${result.year}-${result.month}-${result.day}`,
    year: Number(result.year),
    month: Number(result.month),
    day: Number(result.day)
  };
}

function getLocalTimeMinutes(date, timeZone = DEFAULT_TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);

  const hour = Number(parts.find(part => part.type === 'hour').value);
  const minute = Number(parts.find(part => part.type === 'minute').value);

  return hour * 60 + minute;
}

function getLocalWeekday(date, timeZone = DEFAULT_TIME_ZONE) {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'long'
  }).format(date);

  return [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ].indexOf(weekday);
}

// Availability dates are stored as UTC-midnight date-only values.
// Do not convert them into the therapist's timezone.
function getAvailabilityDateKey(value) {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? ''
    : date.toISOString().slice(0, 10);
}


// ==========================================
// CLIENT MANAGEMENT
// ==========================================

export const listClients = async (req, res) => {
  try {
    const therapistId = req.therapist._id;

    const [clients, lastSessions] = await Promise.all([
      Client.find({ therapist_id: therapistId })
        .sort({ createdAt: -1 })
        .lean(),

      Session.aggregate([
        {
          $match: {
            therapist_id: new mongoose.Types.ObjectId(
              therapistId.toString()
            ),
            status: { $ne: 'cancelled' },
            startsAt: { $lte: new Date() }
          }
        },
        {
          $group: {
            _id: '$client_id',
            lastSessionAt: { $max: '$startsAt' }
          }
        }
      ])
    ]);

    const lastSessionByClient = new Map(
      lastSessions.map(item => [
        item._id?.toString(),
        item.lastSessionAt
      ])
    );

    res.json(
      clients.map(client => ({
        ...client,
        lastSessionAt:
          lastSessionByClient.get(client._id.toString()) || null
      }))
    );
  } catch (error) {
    console.error('List clients error:', error);
    res.status(500).json({
      message: 'Could not load clients.'
    });
  }
};

export const getClientProfile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid client ID.'
      });
    }

    const therapistId = req.therapist._id;
    const clientId = req.params.id;

    const client = await Client.findOne({
      _id: clientId,
      therapist_id: therapistId
    }).lean();

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    const [sessions, payments, notes] = await Promise.all([
      Session.find({
        therapist_id: therapistId,
        client_id: clientId
      }).sort({ startsAt: -1 }).lean(),

      Payment.find({
        therapist_id: therapistId,
        client_id: clientId
      }).sort({ createdAt: -1 }).lean(),

      SessionNote.find({
        therapist_id: therapistId,
        client_id: clientId
      }).sort({ createdAt: -1 }).lean()
    ]);

    res.json({
      client,
      sessions,
      payments,
      notes
    });
  } catch (error) {
    console.error('Get client profile error:', error);
    res.status(500).json({
      message: 'Could not load client profile.'
    });
  }
};

export const createClient = async (req, res) => {
  try {
    const { name, email, phone, status, tags } = req.body || {};

    await assertCanAddClient(req.therapist._id);

    const client = await Client.create({
      name,
      email,
      phone,
      status,
      tags,
      therapist_id: req.therapist._id
    });

    res.status(201).json(client);
  } catch (error) {
    console.error('Create client error:', error);

    res.status(error.status || 500).json({
      message: error.message || 'Could not create client.',
      upgradeRequired: error.upgradeRequired || false,
      clientLimitReached: error.clientLimitReached || false
    });
  }
};

export const updateClient = async (req, res) => {
  try {
    const existingClient = await Client.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    });

    if (!existingClient) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    const allowedFields = [
      'name',
      'email',
      'phone',
      'status',
      'tags'
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, field)) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'No valid client fields were provided.'
      });
    }

    if (
      existingClient.status !== 'active' &&
      updates.status === 'active'
    ) {
      await assertCanAddClient(req.therapist._id);
    }

    const updatedClient = await Client.findOneAndUpdate(
      {
        _id: req.params.id,
        therapist_id: req.therapist._id
      },
      { $set: updates },
      {
        new: true,
        runValidators: true
      }
    );

    res.json(updatedClient);
  } catch (error) {
    console.error('Update client error:', error);

    res.status(error.status || 500).json({
      message: error.message || 'Could not update client.',
      upgradeRequired: error.upgradeRequired || false,
      clientLimitReached: error.clientLimitReached || false
    });
  }
};

// ==========================================
// CLIENT INTAKE AND DIGITAL CONSENT
// ==========================================

const hashIntakeToken = token =>
  createHash('sha256').update(token).digest('hex');

export const createIntakeLink = async (req, res) => {
  try {
    const client = await Client.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    });

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    if (client.intakeSubmittedAt) {
      return res.status(400).json({
        message: 'This client has already submitted the intake form.'
      });
    }

    const token = randomBytes(32).toString('hex');

    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    );

    client.intakeTokenHash = hashIntakeToken(token);
    client.intakeTokenExpiresAt = expiresAt;

    await client.save();

    res.status(201).json({
      message: 'Intake link generated successfully.',
      token,
      expiresAt
    });
  } catch (error) {
    console.error('Create intake link error:', error);

    res.status(500).json({
      message: 'Could not generate intake link.'
    });
  }
};

export const getPublicIntake = async (req, res) => {
  try {
    const tokenHash = hashIntakeToken(req.params.token);

    const client = await Client.findOne({
      intakeTokenHash: tokenHash,
      intakeTokenExpiresAt: { $gt: new Date() },
      intakeSubmittedAt: null
    }).select('name intakeTokenExpiresAt');

    if (!client) {
      return res.status(404).json({
        message: 'This intake link is invalid, expired or already used.'
      });
    }

    res.json({
      clientName: client.name,
      expiresAt: client.intakeTokenExpiresAt
    });
  } catch (error) {
    console.error('Get public intake error:', error);

    res.status(500).json({
      message: 'Could not load the intake form.'
    });
  }
};

export const submitPublicIntake = async (req, res) => {
  try {
    const tokenHash = hashIntakeToken(req.params.token);

    const {
      dateOfBirth,
      gender,
      occupation,
      presentingConcern,
      personalHistory,
      medicalHistory,
      additionalInformation,
      consentAccepted
    } = req.body;

    if (
      typeof presentingConcern !== 'string' ||
      !presentingConcern.trim()
    ) {
      return res.status(400).json({
        message: 'Please enter your presenting concern.'
      });
    }

    if (presentingConcern.trim().length > 5000) {
      return res.status(400).json({
        message: 'Presenting concern is too long.'
      });
    }

    if (consentAccepted !== true) {
      return res.status(400).json({
        message: 'Please accept the digital consent before submitting.'
      });
    }

    const intake = {
      dateOfBirth: String(dateOfBirth || '').slice(0, 20),
      gender: String(gender || '').slice(0, 100),
      occupation: String(occupation || '').slice(0, 150),
      presentingConcern: presentingConcern.trim(),
      personalHistory: String(personalHistory || '').slice(0, 5000),
      medicalHistory: String(medicalHistory || '').slice(0, 5000),
      additionalInformation: String(additionalInformation || '').slice(0, 5000)
    };

    const submittedAt = new Date();

    const client = await Client.findOneAndUpdate(
      {
        intakeTokenHash: tokenHash,
        intakeTokenExpiresAt: { $gt: submittedAt },
        intakeSubmittedAt: null
      },
      {
        $set: {
          intake,
          consent: {
            accepted: true,
            at: submittedAt
          },
          intakeSubmittedAt: submittedAt
        },
        $push: {
          consentHistory: {
            accepted: true,
            acceptedAt: submittedAt,
            version: '1.0',
            consentText:
              'I confirm that the information I have provided is accurate to the best of my knowledge. I understand that this information will be shared with my therapist for the purpose of providing and managing my therapy services. I consent to its collection and use for these purposes.',
            source: 'public-intake'
          }
        },
        $unset: {
          intakeTokenHash: 1,
          intakeTokenExpiresAt: 1
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!client) {
      return res.status(404).json({
        message: 'This intake link is invalid, expired or already used.'
      });
    }

    res.json({
      message: 'Your intake form has been submitted successfully.'
    });
  } catch (error) {
    console.error('Submit public intake error:', error);

    res.status(500).json({
      message: 'Could not submit your intake form.'
    });
  }
};

// ==========================================
// SESSIONS
// ==========================================

export const getSessions = async (req, res) => {
  res.json(
    await Session.find({
      therapist_id: req.therapist._id
    })
      .populate('client_id', 'name email')
      .sort({ startsAt: 1 })
  );
};

export const bookSession = async (req, res) => {
  let transaction;

  try {
    const {
      startsAt,
      duration = 60,
      client_id,
      type = 'Individual therapy'
    } = req.body || {};

    const therapistId = req.therapist._id;

    if (!startsAt || !client_id) {
      return res.status(400).json({
        message: 'Please select a client and appointment date and time.'
      });
    }

    if (!mongoose.Types.ObjectId.isValid(client_id)) {
      return res.status(400).json({
        message: 'Invalid client selected.'
      });
    }

    const start = new Date(startsAt);

    if (Number.isNaN(start.getTime())) {
      return res.status(400).json({
        message: 'Please select a valid appointment date and time.'
      });
    }

    if (start <= new Date()) {
      return res.status(400).json({
        message: 'You have selected a past date or time. Please choose a future appointment slot.'
      });
    }

    const sessionDuration = Number(duration);

    if (
      !Number.isInteger(sessionDuration) ||
      sessionDuration <= 0 ||
      sessionDuration > 240
    ) {
      return res.status(400).json({
        message: 'Please select a valid appointment duration.'
      });
    }

    const client = await Client.findOne({
      _id: client_id,
      therapist_id: therapistId
    });

    if (!client) {
      return res.status(404).json({
        message: 'The selected client was not found in your client list.'
      });
    }

    // Errors thrown inside the transaction retain their HTTP status.
    const bookingError = (status, message) => {
      const error = new Error(message);
      error.statusCode = status;
      return error;
    };

    transaction = await mongoose.startSession();

    let bookedSession = null;
    let bookingTimezone = DEFAULT_TIME_ZONE;

    await transaction.withTransaction(async () => {
      bookedSession = null;

      const availability = await Availability.findOne({
        therapist_id: therapistId
      }).session(transaction);

      if (!availability) {
        throw bookingError(
          400,
          'Please set and save your weekly availability before booking appointments.'
        );
      }

      bookingTimezone =
        availability.timezone || DEFAULT_TIME_ZONE;

      // Validate the therapist's saved timezone.
      try {
        new Intl.DateTimeFormat('en-US', {
          timeZone: bookingTimezone
        });
      } catch {
        throw bookingError(
          400,
          'The therapist has an invalid timezone configured.'
        );
      }

      // Serialize bookings for this therapist.
      // Concurrent booking transactions must write to this same document.
      const currentRevision = Number(availability.revision) || 0;

      const lockedAvailability = await Availability.findOneAndUpdate(
        {
          _id: availability._id,
          $or: [
            { revision: currentRevision },
            { revision: { $exists: false } }
          ]
        },
        {
          $inc: {
            revision: 1
          }
        },
        {
          new: true,
          session: transaction
        }
      );

      if (!lockedAvailability) {
        throw bookingError(
          409,
          'Availability changed while booking. Please try again.'
        );
      }

      // Require intake and consent before a client's first
      // non-cancelled appointment. The availability lock above
      // serializes this check with other bookings for this therapist.
      const previousClientSession = await Session.findOne({
        therapist_id: therapistId,
        client_id,
        status: { $ne: 'cancelled' }
      }).session(transaction);

      if (
        !previousClientSession &&
        (
          !client.intakeSubmittedAt ||
          client.consent?.accepted !== true
        )
      ) {
        throw bookingError(
          409,
          'Please complete the client intake form and digital consent before booking their first session.'
        );
      }

      const localDate = getLocalDateParts(
        start,
        bookingTimezone
      ).date;

      const weekday = getLocalWeekday(
        start,
        bookingTimezone
      );

      const appointmentStart = getLocalTimeMinutes(
        start,
        bookingTimezone
      );

      const appointmentEnd =
        appointmentStart + sessionDuration;

      const specialDate = (
        lockedAvailability.overrides || []
      ).find(item =>
        getAvailabilityDateKey(item.date) === localDate
      );

      if (specialDate?.blocked) {
        throw bookingError(
          400,
          `The therapist is not available on ${localDate}. This date has been blocked.`
        );
      }

      const workingHours = specialDate ||
        (lockedAvailability.weekly || []).find(
          item => Number(item.day) === weekday
        );

      if (!workingHours) {
        const dayName = new Intl.DateTimeFormat('en-IN', {
          timeZone: bookingTimezone,
          weekday: 'long'
        }).format(start);

        throw bookingError(
          400,
          `The therapist is not available on ${dayName}, ${localDate}. Please choose another day.`
        );
      }

      const openingTime = workingHours.start;
      const closingTime = workingHours.end;

      if (
        !openingTime ||
        !closingTime ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(openingTime) ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(closingTime) ||
        openingTime >= closingTime
      ) {
        throw bookingError(
          400,
          'The therapist has invalid working hours for this date.'
        );
      }

      const openingMinutes =
        Number(openingTime.slice(0, 2)) * 60 +
        Number(openingTime.slice(3, 5));

      const closingMinutes =
        Number(closingTime.slice(0, 2)) * 60 +
        Number(closingTime.slice(3, 5));

      if (
        appointmentStart < openingMinutes ||
        appointmentEnd > closingMinutes
      ) {
        throw bookingError(
          400,
          `The appointment must fit within working hours (${openingTime} to ${closingTime}).`
        );
      }

      const allowedDurations =
        lockedAvailability.durations?.length
          ? lockedAvailability.durations.map(Number)
          : [30, 45, 60, 90];

      if (!allowedDurations.includes(sessionDuration)) {
        throw bookingError(
          400,
          `This duration is not available. Choose: ${allowedDurations.join(', ')} minutes.`
        );
      }

      const bufferMinutes = Math.max(
        0,
        Number(lockedAvailability.bufferMinutes) || 0
      );

      // Check individual blocked periods on this local date.
      const blockedSlot = (
        lockedAvailability.blockedSlots || []
      ).find(slot => {
        if (
          getAvailabilityDateKey(slot.date) !== localDate
        ) {
          return false;
        }

        const blockedStart =
          Number(slot.start.slice(0, 2)) * 60 +
          Number(slot.start.slice(3, 5));

        const blockedEnd =
          Number(slot.end.slice(0, 2)) * 60 +
          Number(slot.end.slice(3, 5));

        return (
          appointmentStart < blockedEnd &&
          appointmentEnd > blockedStart
        );
      });

      if (blockedSlot) {
        throw bookingError(
          409,
          'This appointment overlaps a blocked time slot. Please choose another time.'
        );
      }

      const candidateStart =
        start.getTime();

      const candidateEnd =
        candidateStart + sessionDuration * 60000;

      // Include enough earlier sessions to account for the
      // maximum supported session duration and buffer.
      const searchStart = new Date(
        candidateStart - (240 + bufferMinutes) * 60000
      );

      const searchEnd = new Date(
        candidateEnd + bufferMinutes * 60000
      );

      const existingSessions = await Session.find({
        therapist_id: therapistId,
        status: { $ne: 'cancelled' },
        startsAt: {
          $gte: searchStart,
          $lt: searchEnd
        }
      }).session(transaction);

      const clash = existingSessions.some(session => {
        const existingStart =
          new Date(session.startsAt).getTime();

        const existingDuration =
          Number(session.duration) || 60;

        const existingEnd =
          existingStart + existingDuration * 60000;

        // The buffer is enforced between appointments.
        return (
          candidateStart - bufferMinutes * 60000 < existingEnd &&
          candidateEnd + bufferMinutes * 60000 > existingStart
        );
      });

      if (clash) {
        throw bookingError(
          409,
          'This appointment time is already booked or conflicts with the required buffer time. Please choose another slot.'
        );
      }

      const createdSessions = await Session.create(
        [{
          therapist_id: therapistId,
          client_id,
          startsAt: start,
          duration: sessionDuration,
          type,
          status: 'booked',
          timezone: bookingTimezone
        }],
        {
          session: transaction
        }
      );

      bookedSession = createdSessions[0];
    });

    // The transaction has committed successfully here.
    // Send notifications outside the transaction so retries
    // cannot accidentally send duplicate confirmation emails.
    if (client.email && bookedSession) {
      const formattedDate = new Intl.DateTimeFormat('en-IN', {
        timeZone: bookingTimezone,
        dateStyle: 'long'
      }).format(start);

      const formattedTime = new Intl.DateTimeFormat('en-IN', {
        timeZone: bookingTimezone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).format(start);

      try {
        await notify('booking-confirmed', {
          email: client.email,
          subject: 'Your Unfazed Therapy Session is Confirmed',
          message: `Hello ${client.name},

Your therapy session has been successfully booked.

Appointment Details:
Date: ${formattedDate}
Time: ${formattedTime}
Duration: ${sessionDuration} minutes
Session Type: ${type}
Timezone: ${bookingTimezone}

Please contact your therapist if you need to make any changes.

Thank you,
Team Unfazed`
        });
      } catch (notificationError) {
        console.error(
          'Booking confirmation email failed:',
          notificationError.message
        );
      }
    }

    return res.status(201).json({
      message: 'Appointment booked successfully.',
      session: bookedSession
    });

  } catch (error) {
    console.error('Booking error:', error);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message
      });
    }

    return res.status(500).json({
      message: 'Could not book appointment. Please try again.'
    });

  } finally {
    if (transaction) {
      await transaction.endSession();
    }
  }
};



// ==========================================
// AVAILABILITY
// ==========================================

export const saveAvailability = async (req, res) => {
  try {
    const {
      weekly,
      overrides,
      blockedSlots,
      timezone,
      bufferMinutes = 0,
      durations
    } = req.body || {};

    if (
      !Array.isArray(weekly) ||
      !Array.isArray(overrides) ||
      (blockedSlots !== undefined && !Array.isArray(blockedSlots)) ||
      !Array.isArray(durations)
    ) {
      return res.status(400).json({
        message: 'Invalid availability data.'
      });
    }

    const isValidTime = value =>
      typeof value === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

    const isValidDate = value => {
      if (
        typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
      ) {
        return false;
      }

      const parsed = new Date(`${value}T00:00:00.000Z`);

      return (
        !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value
      );
    };

    const existingAvailability = await Availability.findOne({
      therapist_id: req.therapist._id
    });

    const selectedTimezone =
      timezone ||
      existingAvailability?.timezone ||
      'Asia/Kolkata';

    if (
      typeof selectedTimezone !== 'string' ||
      !selectedTimezone.trim()
    ) {
      return res.status(400).json({
        message: 'Please provide a valid timezone.'
      });
    }

    try {
      new Intl.DateTimeFormat('en-US', {
        timeZone: selectedTimezone
      });
    } catch {
      return res.status(400).json({
        message: 'Invalid timezone. Please use a valid IANA timezone.'
      });
    }

    const usedDays = new Set();

    for (const item of weekly) {
      const day = Number(item?.day);

      if (!Number.isInteger(day) || day < 0 || day > 6) {
        return res.status(400).json({
          message: 'Invalid weekday selected.'
        });
      }

      if (usedDays.has(day)) {
        return res.status(400).json({
          message: 'A weekday cannot be added more than once.'
        });
      }

      usedDays.add(day);

      if (
        !isValidTime(item.start) ||
        !isValidTime(item.end) ||
        item.start >= item.end
      ) {
        return res.status(400).json({
          message: 'Please enter valid working hours for every selected day.'
        });
      }
    }

    const usedDates = new Set();

    for (const item of overrides) {
      if (!isValidDate(item?.date)) {
        return res.status(400).json({
          message: 'Please enter a valid special date.'
        });
      }

      if (usedDates.has(item.date)) {
        return res.status(400).json({
          message: 'A special date cannot be added more than once.'
        });
      }

      usedDates.add(item.date);

      if (typeof item.blocked !== 'boolean') {
        return res.status(400).json({
          message: 'Please specify whether the special date is closed.'
        });
      }

      if (
        !item.blocked &&
        (
          !isValidTime(item.start) ||
          !isValidTime(item.end) ||
          item.start >= item.end
        )
      ) {
        return res.status(400).json({
          message: 'Please enter valid working hours for the special date.'
        });
      }
    }

    // Keep existing blocked slots if the frontend does not send them.
    const rawSlots =
      blockedSlots === undefined
        ? (existingAvailability?.blockedSlots || []).map(item => ({
            date: item.date instanceof Date
              ? item.date.toISOString().slice(0, 10)
              : new Date(item.date).toISOString().slice(0, 10),
            start: item.start,
            end: item.end
          }))
        : blockedSlots;

    const usedBlockedSlots = new Set();

    for (const item of rawSlots) {
      if (
        !isValidDate(item?.date) ||
        !isValidTime(item?.start) ||
        !isValidTime(item?.end) ||
        item.start >= item.end
      ) {
        return res.status(400).json({
          message: 'Please enter valid dates and times for blocked slots.'
        });
      }

      const slotKey = `${item.date}|${item.start}|${item.end}`;

      if (usedBlockedSlots.has(slotKey)) {
        return res.status(400).json({
          message: 'Duplicate blocked time slots are not allowed.'
        });
      }

      usedBlockedSlots.add(slotKey);
    }

    const buffer = Number(bufferMinutes);

    if (
      !Number.isInteger(buffer) ||
      buffer < 0 ||
      buffer > 1440
    ) {
      return res.status(400).json({
        message: 'Buffer time must be a whole number between 0 and 1440 minutes.'
      });
    }

    if (
      durations.length === 0 ||
      durations.some(value => {
        const duration = Number(value);

        return (
          !Number.isInteger(duration) ||
          duration <= 0 ||
          duration > 240
        );
      })
    ) {
      return res.status(400).json({
        message: 'Select at least one valid session duration.'
      });
    }

    const validDurations = durations.map(Number);

    if (new Set(validDurations).size !== validDurations.length) {
      return res.status(400).json({
        message: 'Duplicate session durations are not allowed.'
      });
    }

    const savedAvailability = await Availability.findOneAndUpdate(
      {
        therapist_id: req.therapist._id
      },
      {
        $set: {
          therapist_id: req.therapist._id,

          weekly: weekly.map(item => ({
            day: Number(item.day),
            start: item.start,
            end: item.end
          })),

          overrides: overrides.map(item => ({
            date: new Date(`${item.date}T00:00:00.000Z`),
            start: item.blocked ? '' : item.start,
            end: item.blocked ? '' : item.end,
            blocked: item.blocked
          })),

          blockedSlots: rawSlots.map(item => ({
            date: new Date(`${item.date}T00:00:00.000Z`),
            start: item.start,
            end: item.end
          })),

          timezone: selectedTimezone.trim(),
          bufferMinutes: buffer,
          durations: validDurations
        },

        $inc: {
          revision: 1
        }
      },
      {
        upsert: true,
        new: true,
        runValidators: true,
        setDefaultsOnInsert: true
      }
    );

    return res.json(savedAvailability);
  } catch (error) {
    console.error('Save availability error:', error);

    return res.status(500).json({
      message: 'Could not save availability. Please try again.'
    });
  }
};

export const getAvailability = async (req, res) => {
  try {
    const availability = await Availability.findOne({
      therapist_id: req.therapist._id
    });

    res.json(availability || {
      weekly: [],
      overrides: [],
      blockedSlots: [],
      timezone: 'Asia/Kolkata',
      bufferMinutes: 0,
      durations: [30, 45, 60, 90],
      revision: 0
    });
  } catch (error) {
    console.error('Get availability error:', error);

    res.status(500).json({
      message: 'Could not load availability.'
    });
  }
};

// ==========================================
// CLINICAL NOTES
// ==========================================

export const createNote = async (req, res) => {
  const n = await SessionNote.create({
    ...req.body,
    therapist_id: req.therapist._id
  });

  res.status(201).json(n);
};

export const listNotes = async (req, res) => {
  res.json(
    await SessionNote.find({
      therapist_id: req.therapist._id
    })
  );
};

export const sharedNotes = async (req, res) => {
  res.json(
    await SessionNote.find({
      therapist_id: req.params.therapistId,
      client_id: req.params.clientId,
      type: 'shared'
    }).select('content format createdAt')
  );
};

// ==========================================
// PAYMENTS
// ==========================================

export const createPayment = async (req, res) => {
  try {
    const { client_id, amount, currency = 'INR' } = req.body;

    const sessionAmount = Number(amount);

    if (!Number.isFinite(sessionAmount) || sessionAmount <= 0) {
      return res.status(400).json({
        message: 'Please enter a valid session amount.'
      });
    }

    const platformFee = Number((sessionAmount * 0.05).toFixed(2));

    const totalAmount = Number(
      (sessionAmount + platformFee).toFixed(2)
    );

    const payment = await Payment.create({
      therapist_id: req.therapist._id,
      client_id,
      amount: totalAmount,
      platform_fee: platformFee,
      net_amount: sessionAmount,
      currency,
      status: 'pending'
    });

    res.status(201).json({
      payment,
      breakdown: {
        sessionAmount,
        platformFee,
        platformFeePercentage: 5,
        totalAmount,
        therapistReceives: sessionAmount
      },
      mode: 'demo',
      message: 'Payment recorded. Configure Razorpay keys and webhook before accepting real payments.'
    });
  } catch (error) {
    res.status(500).json({
      message: 'Could not create payment.',
      error: error.message
    });
  }
};

export const listPayments = async (req, res) => {
  res.json(
    await Payment.find({
      therapist_id: req.therapist._id
    }).sort({ createdAt: -1 })
  );
};

export const markPaymentPaid = async (req, res) => {
  try {
    const payment = await Payment.findOneAndUpdate(
      {
        _id: req.params.id,
        therapist_id: req.therapist._id,
        status: 'pending'
      },
      {
        $set: {
          status: 'paid'
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!payment) {
      const existingPayment = await Payment.findOne({
        _id: req.params.id,
        therapist_id: req.therapist._id
      });

      if (!existingPayment) {
        return res.status(404).json({
          message: 'Payment not found.'
        });
      }

      return res.status(400).json({
        message: 'This payment is not pending.'
      });
    }

    res.status(200).json({
      message: 'Payment marked as paid successfully.',
      payment
    });
  } catch (error) {
    console.error('Mark payment paid error:', error);

    res.status(500).json({
      message: 'Could not update payment status.',
      error: error.message
    });
  }
};

export const invoice = async (req, res) => {
  const p = await Payment.findOne({
    _id: req.params.id,
    therapist_id: req.therapist._id
  });

  if (!p) return res.sendStatus(404);

  createInvoice(res, p);
};

// ==========================================
// PACKAGES
// ==========================================

export const listPackages = async (req, res) => {
  res.json(
    await Package.find({
      therapist_id: req.therapist._id
    })
  );
};

export const createPackage = async (req, res) => {
  const p = await Package.create({
    ...req.body,
    therapist_id: req.therapist._id
  });

  res.status(201).json(p);
};

// ==========================================
// LEADS
// ==========================================

export const createLead = async (req, res) => {
  const l = await Lead.create({
    ...req.body,
    therapist_id: req.params.therapistId
  });

  await notify('new-lead', {
    leadId: l._id
  });

  res.status(201).json({
    message: 'Request received',
    lead: l
  });
};

// ==========================================
// DASHBOARD
// ==========================================

export const dashboard = async (req, res) => {
  const id = req.therapist._id;

  const [clients, sessions, payments, upcoming] = await Promise.all([
    Client.countDocuments({
      therapist_id: id,
      status: 'active'
    }),

    Session.countDocuments({
      therapist_id: id
    }),

    Payment.aggregate([
      {
        $match: {
          therapist_id: id,
          status: 'paid'
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$net_amount' }
        }
      }
    ]),

    Session.find({
      therapist_id: id,
      startsAt: { $gte: new Date() },
      status: 'booked'
    })
      .populate('client_id', 'name')
      .sort({ startsAt: 1 })
      .limit(5)
  ]);

  res.json({
    activeClients: clients,
    totalSessions: sessions,
    revenue: payments[0]?.total || 0,
    upcoming
  });
};

// ==========================================
// ANALYTICS
// ==========================================

export const analytics = async (req, res) => {
  const id = req.therapist._id;

  const revenue = await Payment.aggregate([
    {
      $match: {
        therapist_id: id,
        status: 'paid'
      }
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m',
            date: '$createdAt'
          }
        },
        revenue: { $sum: '$net_amount' }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  const status = await Session.aggregate([
    { $match: { therapist_id: id } },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);

  res.json({
    revenueTrend: revenue,
    sessionStatus: status
  });
};

// ==========================================
// SUBSCRIPTION PLANS
// ==========================================

export const getSubscriptionPlans = async (req, res) => {
  try {
    const plans = await SubscriptionTierConfig.find()
      .select('-__v')
      .sort({ monthlyPrice: 1 });

    res.json(plans);
  } catch (error) {
    console.error('Get subscription plans error:', error);

    res.status(500).json({
      message: 'Could not load subscription plans.'
    });
  }
};

export const getCurrentSubscription = async (req, res) => {
  try {
    const subscription = await getSubscriptionDetails(
      req.therapist._id
    );

    res.json(subscription);
  } catch (error) {
    console.error('Get current subscription error:', error);

    res.status(error.status || 500).json({
      message: error.message || 'Could not load subscription details.'
    });
  }
};
