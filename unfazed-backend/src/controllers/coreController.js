
import mongoose from 'mongoose';
import { createHash, randomBytes } from 'node:crypto';

import Client from '../models/Client.js';
import Session from '../models/Session.js';
import SessionNote from '../models/SessionNote.js';
import Availability from '../models/Availability.js';
import Payment from '../models/Payment.js';
import Package from '../models/Package.js';
import ClientPackage from '../models/ClientPackage.js';
import {
  isRazorpayConfigured,
  getRazorpayKeyId,
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyCheckoutSignature
} from '../services/paymentService.js';
import Lead from '../models/Lead.js';

import { notify } from '../services/notificationService.js';
import { createInvoice } from '../services/invoiceService.js';
import { fulfilPaidPayment } from '../services/paymentFulfilmentService.js';
import {
  assertCanAddClient,
  assertFeature,
  getSubscriptionDetails
} from '../services/entitlementService.js';

import SubscriptionTierConfig from '../models/SubscriptionTierConfig.js';


function demoPaymentsEnabled() {
  return (
    process.env.NODE_ENV === 'development' &&
    process.env.ENABLE_DEMO_PAYMENTS === 'true' &&
    mongoose.connection.readyState === 1 &&
    mongoose.connection.name === 'unfazed_test'
  );
}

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
  try {
    const sessions = await Session.find({
      therapist_id: req.therapist._id
    })
      .populate('client_id', 'name email')
      .populate({
        path: 'clientPackage_id',
        select: 'package_id totalSessions remainingSessions usedSessions expiresAt status',
        populate: {
          path: 'package_id',
          select: 'name'
        }
      })
      .sort({ startsAt: 1 });

    return res.json(sessions);
  } catch (error) {
    console.error('Get sessions error:', error);
    return res.status(500).json({
      message: 'Could not load sessions.'
    });
  }
};

export const listClientPackages = async (req, res) => {
  try {
    const { client_id } = req.query;

    if (!client_id || !mongoose.isValidObjectId(client_id)) {
      return res.status(400).json({
        message: 'A valid client ID is required.'
      });
    }

    const client = await Client.findOne({
      _id: client_id,
      therapist_id: req.therapist._id
    }).select('_id');

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    const clientPackages = await ClientPackage.find({
      therapist_id: req.therapist._id,
      client_id: client._id,
      status: 'active',
      expiresAt: { $gt: new Date() },
      remainingSessions: { $gt: 0 }
    })
      .populate('package_id', 'name sessions validityDays')
      .sort({ expiresAt: 1 });

    return res.json(clientPackages);
  } catch (error) {
    console.error('List client packages error:', error);
    return res.status(500).json({
      message: 'Could not load client package credits.'
    });
  }
};

export const bookSession = async (req, res, options = {}) => {
  const {
    sessionStatus = 'booked',
    paymentId = null,
    holdExpiresAt = null,
    clientPackageId = null
  } = options;

  if (
    !['booked', 'pending'].includes(sessionStatus) ||
    (sessionStatus === 'pending' && (
      !paymentId ||
      !mongoose.Types.ObjectId.isValid(paymentId) ||
      !holdExpiresAt ||
      new Date(holdExpiresAt) <= new Date()
    ))
  ) {
    return res.status(400).json({
      message: 'Invalid booking reservation options.'
    });
  }
  let transaction;

  try {
    const {
      startsAt,
      duration = 60,
      client_id,
      type = 'Individual therapy'
    } = req.body || {};

    const therapistId = req.therapist._id;
    const selectedClientPackageId =
      clientPackageId || req.body?.clientPackage_id || null;

    if (
      selectedClientPackageId &&
      !mongoose.isValidObjectId(selectedClientPackageId)
    ) {
      return res.status(400).json({
        message: 'Invalid client package selected.'
      });
    }

    if (selectedClientPackageId && sessionStatus !== 'booked') {
      return res.status(400).json({
        message: 'Package credits cannot be used for pending payment reservations.'
      });
    }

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
        $or: [
          { status: { $ne: 'pending' } },
          {
            status: 'pending',
            holdExpiresAt: { $gt: new Date() }
          }
        ],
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

      let consumedClientPackage = null;

      if (selectedClientPackageId) {
        consumedClientPackage = await ClientPackage.findOneAndUpdate(
          {
            _id: selectedClientPackageId,
            therapist_id: therapistId,
            client_id,
            status: 'active',
            expiresAt: { $gt: new Date() },
            remainingSessions: { $gt: 0 }
          },
          {
            $inc: {
              remainingSessions: -1,
              usedSessions: 1
            }
          },
          {
            new: true,
            session: transaction
          }
        );

        if (!consumedClientPackage) {
          throw bookingError(
            409,
            'This package has expired or has no remaining session credits.'
          );
        }

        if (consumedClientPackage.remainingSessions === 0) {
          consumedClientPackage.status = 'exhausted';
          await consumedClientPackage.save({ session: transaction });
        }
      }

      const createdSessions = await Session.create(
        [{
          therapist_id: therapistId,
          client_id,
          startsAt: start,
          duration: sessionDuration,
          type,
          status: sessionStatus,
          timezone: bookingTimezone,
          payment_id: paymentId,
          holdExpiresAt: sessionStatus === 'pending'
            ? holdExpiresAt
            : null,
          clientPackage_id: consumedClientPackage?._id || null,
          packageCreditUsed: Boolean(consumedClientPackage)
        }],
        {
          session: transaction
        }
      );

      bookedSession = createdSessions[0];

      // Link the pending session and payment in the same transaction.
      if (sessionStatus === 'pending') {
        const linkedPayment = await Payment.findOneAndUpdate(
          {
            _id: paymentId,
            therapist_id: therapistId,
            client_id,
            purpose: 'session',
            status: 'pending'
          },
          {
            $set: {
              session_id: bookedSession._id
            }
          },
          {
            new: true,
            session: transaction
          }
        );

        if (!linkedPayment) {
          throw bookingError(
            409,
            'The payment reservation is no longer valid. Please try again.'
          );
        }
      }
    });

    // The transaction has committed successfully here.
    // Send notifications outside the transaction so retries
    // cannot accidentally send duplicate confirmation emails.
    if (
      sessionStatus === 'booked' &&
      client.email &&
      bookedSession
    ) {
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
      message: sessionStatus === 'pending'
        ? 'Appointment time temporarily reserved. Complete payment to confirm.'
        : 'Appointment booked successfully.',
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

export const cancelSession = async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({
      message: 'Invalid session ID.'
    });
  }

  const transaction = await mongoose.startSession();

  try {
    transaction.startTransaction();

    const session = await Session.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    }).session(transaction);

    if (!session) {
      await transaction.abortTransaction();

      return res.status(404).json({
        message: 'Session not found.'
      });
    }

    if (session.status !== 'booked') {
      await transaction.abortTransaction();

      return res.status(409).json({
        message: 'Only booked sessions can be cancelled.'
      });
    }

    const now = new Date();

    const update = {
      status: 'cancelled',
      cancelledAt: now
    };

    if (session.packageCreditUsed) {
      if (!session.clientPackage_id) {
        throw new Error(
          'Package-funded session is missing its client package reference.'
        );
      }

      if (session.packageCreditRestoredAt) {
        const error = new Error(
          'Package credit was already restored for this session.'
        );
        error.statusCode = 409;
        throw error;
      }

      update.packageCreditRestoredAt = now;
    }

    const cancelledSession = await Session.findOneAndUpdate(
      {
        _id: session._id,
        therapist_id: req.therapist._id,
        status: 'booked',
        ...(session.packageCreditUsed
          ? { packageCreditRestoredAt: null }
          : {})
      },
      {
        $set: update
      },
      {
        new: true,
        runValidators: true,
        session: transaction
      }
    );

    if (!cancelledSession) {
      const error = new Error(
        'Session status changed before cancellation. Please refresh and try again.'
      );
      error.statusCode = 409;
      throw error;
    }

    let creditRestored = false;

    if (session.packageCreditUsed) {
      const clientPackage = await ClientPackage.findOne({
        _id: session.clientPackage_id,
        therapist_id: req.therapist._id,
        client_id: session.client_id
      }).session(transaction);

      if (!clientPackage) {
        throw new Error(
          'The client package linked to this session could not be found.'
        );
      }

      // A refunded package is not reactivated by cancelling an appointment.
      if (clientPackage.status !== 'refunded') {
        const restoredPackage = await ClientPackage.findOneAndUpdate(
          {
            _id: clientPackage._id,
            therapist_id: req.therapist._id,
            client_id: session.client_id,
            usedSessions: { $gt: 0 },
            remainingSessions: { $lt: clientPackage.totalSessions }
          },
          {
            $inc: {
              remainingSessions: 1,
              usedSessions: -1
            },
            $set: {
              status: clientPackage.expiresAt <= now
                ? 'expired'
                : 'active'
            }
          },
          {
            new: true,
            session: transaction
          }
        );

        if (!restoredPackage) {
          throw new Error(
            'Package credit could not be restored safely.'
          );
        }

        creditRestored = true;
      }
    }

    await transaction.commitTransaction();

    return res.status(200).json({
      message: creditRestored
        ? 'Session cancelled and package credit restored.'
        : 'Session cancelled successfully.',
      session: cancelledSession,
      creditRestored
    });
  } catch (error) {
    if (transaction.inTransaction()) {
      await transaction.abortTransaction();
    }

    console.error('Cancel session error:', error);

    return res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : 'Could not cancel session. Please try again.'
    });
  } finally {
    await transaction.endSession();
  }
};



const NOTIFICATION_CLAIM_TIMEOUT_MS = 10 * 60 * 1000;

async function sendSessionFollowUpEmail(session, therapist) {
  const now = new Date();
  const staleClaim = new Date(now.getTime() - NOTIFICATION_CLAIM_TIMEOUT_MS);

  const claimed = await Session.findOneAndUpdate(
    {
      _id: session._id,
      status: 'completed',
      followUpSentAt: null,
      followUpStatus: 'pending',
      $or: [
        { followUpClaimedAt: null },
        { followUpClaimedAt: { $lt: staleClaim } }
      ]
    },
    {
      $set: {
        followUpStatus: 'sending',
        followUpClaimedAt: now
      }
    },
    { new: true }
  );

  if (!claimed) return { sent: false, skipped: true };

  try {
    const client = claimed.client_id
      ? await Client.findById(claimed.client_id).select('name email')
      : null;

    if (!client?.email) {
      await Session.updateOne(
        { _id: claimed._id, followUpStatus: 'sending' },
        { $set: { followUpStatus: 'pending' }, $unset: { followUpClaimedAt: 1 } }
      );
      return { sent: false, reason: 'No client email' };
    }

    const formattedDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: claimed.timezone || 'Asia/Kolkata',
      dateStyle: 'long'
    }).format(claimed.startsAt);

    const result = await notify('session-follow-up', {
      email: client.email,
      subject: 'Thank You for Your Session - Unfazed',
      message: `Hello ${client.name || 'there'},

Thank you for attending your therapy session.

Session Details:
Date: ${formattedDate}
Duration: ${claimed.duration || 60} minutes
Therapist: ${therapist.name || 'Your therapist'}

We appreciate the time you took for your session. Please contact your therapist if you have any questions or need assistance with your next appointment.

Take care,
Team Unfazed`
    });

    if (result?.queued) {
      await Session.updateOne(
        { _id: claimed._id, followUpStatus: 'sending' },
        {
          $set: {
            followUpStatus: 'sent',
            followUpSentAt: new Date()
          },
          $unset: { followUpClaimedAt: 1 }
        }
      );
      return { sent: true };
    }

    await Session.updateOne(
      { _id: claimed._id, followUpStatus: 'sending' },
      { $set: { followUpStatus: 'pending' }, $unset: { followUpClaimedAt: 1 } }
    );
    return { sent: false };
  } catch (error) {
    await Session.updateOne(
      { _id: claimed._id, followUpStatus: 'sending' },
      { $set: { followUpStatus: 'pending' }, $unset: { followUpClaimedAt: 1 } }
    );
    console.error('Session follow-up email failed:', error.message);
    return { sent: false, error: error.message };
  }
}

async function sendManualPaymentConfirmation(payment, therapist) {
  const now = new Date();
  const staleClaim = new Date(now.getTime() - NOTIFICATION_CLAIM_TIMEOUT_MS);

  const claimed = await Payment.findOneAndUpdate(
    {
      _id: payment._id,
      gateway: 'manual',
      status: 'paid',
      paymentConfirmationSentAt: null,
      paymentConfirmationStatus: 'pending',
      $or: [
        { paymentConfirmationClaimedAt: null },
        { paymentConfirmationClaimedAt: { $lt: staleClaim } }
      ]
    },
    {
      $set: {
        paymentConfirmationStatus: 'sending',
        paymentConfirmationClaimedAt: now
      }
    },
    { new: true }
  );

  if (!claimed) return { sent: false, skipped: true };

  try {
    const client = claimed.client_id
      ? await Client.findById(claimed.client_id).select('name email')
      : null;

    if (!client?.email) {
      await Payment.updateOne(
        { _id: claimed._id, paymentConfirmationStatus: 'sending' },
        {
          $set: { paymentConfirmationStatus: 'pending' },
          $unset: { paymentConfirmationClaimedAt: 1 }
        }
      );
      return { sent: false, reason: 'No client email' };
    }

    const currency = claimed.currency || 'INR';
    const formattedAmount = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency
    }).format(claimed.amount);

    const formattedPaidAt = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'long',
      timeStyle: 'short'
    }).format(claimed.paidAt || new Date());

    const purposeLabel = claimed.purpose === 'session'
      ? 'Therapy session'
      : claimed.purpose === 'package'
        ? 'Therapy package'
        : 'Payment';

    const result = await notify('payment-confirmed', {
      email: client.email,
      subject: 'Payment Received - Unfazed',
      message: `Hello ${client.name || 'there'},

Your payment has been successfully recorded.

Payment Details:
Amount: ${formattedAmount}
Payment Date: ${formattedPaidAt}
Purpose: ${purposeLabel}
Therapist: ${therapist.name || 'Your therapist'}
Payment Method: Offline / Manual

Thank you,
Team Unfazed`
    });

    if (result?.queued) {
      await Payment.updateOne(
        { _id: claimed._id, paymentConfirmationStatus: 'sending' },
        {
          $set: {
            paymentConfirmationStatus: 'sent',
            paymentConfirmationSentAt: new Date()
          },
          $unset: { paymentConfirmationClaimedAt: 1 }
        }
      );
      return { sent: true };
    }

    await Payment.updateOne(
      { _id: claimed._id, paymentConfirmationStatus: 'sending' },
      {
        $set: { paymentConfirmationStatus: 'pending' },
        $unset: { paymentConfirmationClaimedAt: 1 }
      }
    );
    return { sent: false };
  } catch (error) {
    await Payment.updateOne(
      { _id: claimed._id, paymentConfirmationStatus: 'sending' },
      {
        $set: { paymentConfirmationStatus: 'pending' },
        $unset: { paymentConfirmationClaimedAt: 1 }
      }
    );
    console.error('Payment confirmation email failed:', error.message);
    return { sent: false, error: error.message };
  }
}

export const completeSession = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid session ID.'
      });
    }

    const session = await Session.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    });

    if (!session) {
      return res.status(404).json({
        message: 'Session not found.'
      });
    }

    if (session.status !== 'booked') {
      return res.status(409).json({
        message: 'Only booked sessions can be marked as completed.'
      });
    }

    const now = new Date();
    const sessionEnd = new Date(
      new Date(session.startsAt).getTime() +
      Number(session.duration || 60) * 60 * 1000
    );

    if (now < sessionEnd) {
      return res.status(409).json({
        message: 'This session cannot be completed before its scheduled end time.'
      });
    }

    // Atomic status transition prevents duplicate completion notifications.
    const completedSession = await Session.findOneAndUpdate(
      {
        _id: session._id,
        therapist_id: req.therapist._id,
        status: 'booked'
      },
      {
        $set: {
          status: 'completed',
          completedAt: now,
          followUpStatus: 'pending'
        }
      },
      {
        new: true,
        runValidators: true
      }
    );

    if (!completedSession) {
      return res.status(409).json({
        message: 'Session status changed. Please refresh and try again.'
      });
    }

    const followUpResult = await sendSessionFollowUpEmail(
      completedSession,
      req.therapist
    );
    const followUpEmailSent = Boolean(followUpResult.sent);

    return res.status(200).json({
      message: followUpEmailSent
        ? 'Session completed and follow-up email sent to the client.'
        : 'Session completed. The follow-up email could not be sent.',
      session: completedSession,
      followUpEmailSent
    });
  } catch (error) {
    console.error('Complete session error:', error);

    return res.status(500).json({
      message: 'Could not complete this session. Please try again.'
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

const hashSharedNotesToken = token =>
  createHash('sha256').update(token).digest('hex');

export const createSharedNotesLink = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid client ID.'
      });
    }

    const client = await Client.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    });

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    // Generating a new token revokes any previously generated link.
    const token = randomBytes(32).toString('hex');

    client.sharedNotesTokenHash = hashSharedNotesToken(token);
    await client.save();

    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Referrer-Policy', 'no-referrer');

    return res.status(201).json({
      message: 'Shared-notes access link generated successfully.',
      token
    });
  } catch (error) {
    console.error('Create shared-notes link error:', error);

    return res.status(500).json({
      message: 'Could not generate the shared-notes link.'
    });
  }
};

export const createNote = async (req, res) => {
  try {
    const {
      client_id,
      session_id,
      type = 'private',
      format = 'freeform',
      content = '',
      contentJson = null,
      structured = null
    } = req.body || {};

    if (!mongoose.isValidObjectId(client_id)) {
      return res.status(400).json({
        message: 'Please select a valid client.'
      });
    }

    if (!['private', 'shared'].includes(type)) {
      return res.status(400).json({
        message: 'Note visibility must be private or shared.'
      });
    }

    if (!['freeform', 'SOAP', 'DAP'].includes(format)) {
      return res.status(400).json({
        message: 'Unsupported clinical note format.'
      });
    }

    // Structured SOAP/DAP templates are a tier-controlled feature.
    // Freeform rich-text notes remain available on every plan.
    if (format !== 'freeform') {
      await assertFeature(req.therapist._id, 'templates');
    }

    if (
      typeof content !== 'string' ||
      content.length > 100000 ||
      (contentJson !== null &&
        (typeof contentJson !== 'object' || Array.isArray(contentJson))) ||
      (structured !== null &&
        (typeof structured !== 'object' || Array.isArray(structured)))
    ) {
      return res.status(400).json({
        message: 'Invalid clinical note content.'
      });
    }

    if (format === 'freeform') {
      if (structured !== null || !content.trim()) {
        return res.status(400).json({
          message: 'Freeform notes require text content and cannot contain structured fields.'
        });
      }
    } else {
      const allowedFields = format === 'SOAP'
        ? ['subjective', 'objective', 'assessment', 'plan']
        : ['data', 'assessment', 'plan'];

      if (contentJson !== null || !structured || Object.keys(structured).some(
        key => !allowedFields.includes(key)
      )) {
        return res.status(400).json({
          message: `Invalid ${format} note structure.`
        });
      }

      const invalidField = Object.entries(structured).some(
        ([key, value]) =>
          !allowedFields.includes(key) ||
          typeof value !== 'string' ||
          value.length > 20000
      );

      const hasContent = allowedFields.some(
        field => typeof structured[field] === 'string' &&
          structured[field].trim().length > 0
      );

      if (invalidField || !hasContent) {
        return res.status(400).json({
          message: `Please provide valid content in at least one ${format} field.`
        });
      }
    }

    const client = await Client.findOne({
      _id: client_id,
      therapist_id: req.therapist._id
    }).select('_id');

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    let sessionObjectId = null;

    if (session_id) {
      if (!mongoose.isValidObjectId(session_id)) {
        return res.status(400).json({
          message: 'Invalid session ID.'
        });
      }

      const session = await Session.findOne({
        _id: session_id,
        therapist_id: req.therapist._id,
        client_id: client._id
      }).select('_id');

      if (!session) {
        return res.status(400).json({
          message: 'The selected session does not belong to this client.'
        });
      }

      sessionObjectId = session._id;
    }

    const note = await SessionNote.create({
      therapist_id: req.therapist._id,
      client_id: client._id,
      session_id: sessionObjectId,
      type,
      format,
      content: content.trim(),
      contentJson,
      structured
    });

    return res.status(201).json(note);
  } catch (error) {
    if (error.upgradeRequired) {
      return res.status(error.status || 403).json({
        message: error.message,
        upgradeRequired: true
      });
    }

    console.error('Create clinical note error:', error);

    return res.status(error.status || 500).json({
      message: error.message || 'Could not save the clinical note.'
    });
  }
};

export const listNotes = async (req, res) => {
  const notes = await SessionNote.find({
    therapist_id: req.therapist._id
  }).sort({ createdAt: -1 });

  // This endpoint is therapist-authenticated and intentionally includes
  // both private and shared notes belonging to that therapist.
  res.json(notes);
};

export const getPublicSharedNotes = async (req, res) => {
  try {
    const token = req.params.token;

    if (
      typeof token !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      return res.status(404).json({
        message: 'This shared-notes link is invalid or has been revoked.'
      });
    }

    const client = await Client.findOne({
      sharedNotesTokenHash: hashSharedNotesToken(token)
    }).select('+sharedNotesTokenHash _id therapist_id name');

    if (!client) {
      return res.status(404).json({
        message: 'This shared-notes link is invalid or has been revoked.'
      });
    }

    // The database query itself excludes private notes.
    const notes = await SessionNote.find({
      therapist_id: client.therapist_id,
      client_id: client._id,
      type: 'shared'
    })
      .select('_id content contentJson format structured createdAt updatedAt')
      .sort({ createdAt: -1 })
      .lean();

    // Sanitize rich text instead of exposing arbitrary stored Mixed data.
    const allowedNodes = new Set([
      'doc', 'paragraph', 'text', 'heading',
      'bulletList', 'orderedList', 'listItem',
      'blockquote', 'hardBreak', 'horizontalRule', 'codeBlock'
    ]);
    const allowedMarks = new Set(['bold', 'italic', 'strike', 'code']);

    const sanitizeTipTapNode = (node, depth = 0, budget = { count: 0 }) => {
      if (
        !node ||
        typeof node !== 'object' ||
        Array.isArray(node) ||
        depth > 20 ||
        budget.count >= 5000 ||
        !allowedNodes.has(node.type)
      ) {
        return null;
      }

      budget.count += 1;

      if (node.type === 'text' && typeof node.text !== 'string') {
        return null;
      }

      const safeNode = { type: node.type };

      if (node.type === 'text') {
        safeNode.text = node.text.slice(0, 100000);
      }

      if (node.type === 'heading') {
        const level = Number(node.attrs?.level);
        safeNode.attrs = {
          level: Number.isInteger(level) && level >= 1 && level <= 3
            ? level
            : 1
        };
      }

      if (Array.isArray(node.marks)) {
        const marks = node.marks
          .filter(mark =>
            mark &&
            typeof mark === 'object' &&
            allowedMarks.has(mark.type)
          )
          .map(mark => ({ type: mark.type }));

        if (marks.length) safeNode.marks = marks;
      }

      if (Array.isArray(node.content)) {
        safeNode.content = node.content
          .map(child => sanitizeTipTapNode(child, depth + 1, budget))
          .filter(Boolean);
      }

      return safeNode;
    };

    const structuredFields = {
      SOAP: ['subjective', 'objective', 'assessment', 'plan'],
      DAP: ['data', 'assessment', 'plan']
    };

    const safeNotes = notes.map(note => {
      const format = ['freeform', 'SOAP', 'DAP'].includes(note.format)
        ? note.format
        : 'freeform';

      let safeStructured = null;
      if (format === 'SOAP' || format === 'DAP') {
        safeStructured = {};
        for (const field of structuredFields[format]) {
          const value = note.structured?.[field];
          if (typeof value === 'string') {
            safeStructured[field] = value.slice(0, 20000);
          }
        }
      }

      const safeContentJson = format === 'freeform' && note.contentJson
        ? sanitizeTipTapNode(note.contentJson)
        : null;

      return {
        id: String(note._id),
        content: typeof note.content === 'string'
          ? note.content.slice(0, 100000)
          : '',
        contentJson: safeContentJson,
        format,
        structured: safeStructured,
        createdAt: note.createdAt,
        updatedAt: note.updatedAt
      };
    });

    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Referrer-Policy', 'no-referrer');

    return res.json({
      clientName: client.name,
      notes: safeNotes
    });
  } catch (error) {
    console.error('Get public shared notes error:', error);

    return res.status(500).json({
      message: 'Could not load shared clinical notes.'
    });
  }
};

// ==========================================
// PAYMENTS
// ==========================================

export const createPayment = async (req, res) => {
  try {
    const {
      client_id,
      purpose = 'manual',
      package_id,
      amount,
      currency
    } = req.body;

    if (!['manual', 'package'].includes(purpose)) {
      return res.status(400).json({
        message: 'Unsupported payment purpose.'
      });
    }

    if (!client_id || !mongoose.isValidObjectId(client_id)) {
      return res.status(400).json({
        message: 'Please select a valid client.'
      });
    }

    const client = await Client.findOne({
      _id: client_id,
      therapist_id: req.therapist._id
    });

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    let packageRecord = null;
    let paymentAmount;
    let packageSnapshot = null;
    let normalizedCurrency;

    if (purpose === 'package') {
      if (!package_id || !mongoose.isValidObjectId(package_id)) {
        return res.status(400).json({
          message: 'Please select a valid package.'
        });
      }

      packageRecord = await Package.findOne({
        _id: package_id,
        therapist_id: req.therapist._id,
        active: true
      });

      if (!packageRecord) {
        return res.status(404).json({
          message: 'Active package not found.'
        });
      }

      paymentAmount = Number(packageRecord.price);
      normalizedCurrency = String(
        req.therapist.currency || 'INR'
      ).toUpperCase();

      packageSnapshot = {
        name: packageRecord.name,
        sessions: packageRecord.sessions,
        validityDays: packageRecord.validityDays,
        price: packageRecord.price
      };
    } else {
      paymentAmount = Number(amount);
      normalizedCurrency = String(
        currency || req.therapist.currency || 'INR'
      ).toUpperCase();
    }

    if (
      !Number.isFinite(paymentAmount) ||
      paymentAmount <= 0 ||
      !/^[A-Z]{3}$/.test(normalizedCurrency)
    ) {
      return res.status(400).json({
        message: 'Please enter a valid amount and currency.'
      });
    }

    const platformFee = Number(
      (paymentAmount * 0.05).toFixed(2)
    );

    const totalAmount = Number(
      (paymentAmount + platformFee).toFixed(2)
    );

    const payment = await Payment.create({
      therapist_id: req.therapist._id,
      client_id: client._id,
      package_id: packageRecord?._id || null,
      purpose,
      gateway: 'manual',
      amount: totalAmount,
      platform_fee: platformFee,
      net_amount: paymentAmount,
      currency: normalizedCurrency,
      status: 'pending',
      metadata: {
        paymentMethod: 'offline',
        ...(packageSnapshot ? { packageSnapshot } : {})
      }
    });

    return res.status(201).json({
      payment,
      breakdown: {
        itemAmount: paymentAmount,
        platformFee,
        platformFeePercentage: 5,
        totalAmount,
        therapistReceives: paymentAmount
      },
      mode: 'manual',
      message: 'Offline payment recorded as pending. Mark it as paid only after receiving the payment.'
    });
  } catch (error) {
    console.error('Create manual payment error:', error);

    return res.status(500).json({
      message: 'Could not create payment.'
    });
  }
};

export const createRazorpayPaymentOrder = async (req, res) => {
  let payment;

  try {
    if (!isRazorpayConfigured()) {
      return res.status(503).json({
        message: 'Online payments are not configured yet.'
      });
    }

    const {
      client_id,
      purpose = 'manual',
      package_id,
      amount,
      currency
    } = req.body;

    if (!['manual', 'package'].includes(purpose)) {
      return res.status(400).json({
        message: 'Unsupported payment purpose.'
      });
    }

    if (!client_id || !mongoose.isValidObjectId(client_id)) {
      return res.status(400).json({
        message: 'Please select a valid client.'
      });
    }

    const client = await Client.findOne({
      _id: client_id,
      therapist_id: req.therapist._id
    });

    if (!client) {
      return res.status(404).json({
        message: 'Client not found.'
      });
    }

    let packageRecord = null;
    let sessionAmount;
    let packageSnapshot = null;

    if (purpose === 'package') {
      if (!package_id || !mongoose.isValidObjectId(package_id)) {
        return res.status(400).json({
          message: 'Please select a valid package.'
        });
      }

      packageRecord = await Package.findOne({
        _id: package_id,
        therapist_id: req.therapist._id,
        active: true
      });

      if (!packageRecord) {
        return res.status(404).json({
          message: 'Active package not found.'
        });
      }

      sessionAmount = Number(packageRecord.price);

      packageSnapshot = {
        name: packageRecord.name,
        sessions: packageRecord.sessions,
        validityDays: packageRecord.validityDays,
        price: packageRecord.price
      };
    } else {
      sessionAmount = Number(amount);
    }

    // Package prices always use the therapist's configured currency.
    // Only manual payments may provide a currency in the request.
    const normalizedCurrency = String(
      purpose === 'package'
        ? (req.therapist.currency || 'INR')
        : (currency || req.therapist.currency || 'INR')
    ).toUpperCase();

    if (
      !Number.isFinite(sessionAmount) ||
      sessionAmount <= 0 ||
      !/^[A-Z]{3}$/.test(normalizedCurrency)
    ) {
      return res.status(400).json({
        message: 'Please enter a valid amount and currency.'
      });
    }

    const platformFee = Number(
      (sessionAmount * 0.05).toFixed(2)
    );

    const totalAmount = Number(
      (sessionAmount + platformFee).toFixed(2)
    );

    payment = await Payment.create({
      therapist_id: req.therapist._id,
      client_id: client._id,
      package_id: packageRecord?._id || null,
      purpose,
      gateway: 'razorpay',
      amount: totalAmount,
      platform_fee: platformFee,
      net_amount: sessionAmount,
      currency: normalizedCurrency,
      status: 'pending',
      metadata: {
        paymentMethod: 'razorpay',
        ...(packageSnapshot ? { packageSnapshot } : {})
      }
    });

    const order = await createRazorpayOrder({
      amount: totalAmount,
      currency: normalizedCurrency,
      receipt: `unfazed_${payment._id}`,
      notes: {
        paymentId: String(payment._id),
        therapistId: String(req.therapist._id),
        clientId: String(client._id),
        purpose
      }
    });

    payment.gateway_order_id = order.id;
    await payment.save();

    return res.status(201).json({
      paymentId: payment._id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getRazorpayKeyId(),
      purpose,
      package: packageSnapshot,
      breakdown: {
        itemAmount: sessionAmount,
        platformFee,
        totalAmount
      }
    });
  } catch (error) {
    console.error('Create Razorpay order error:', error);

    if (payment) {
      payment.status = 'failed';
      await payment.save().catch(saveError => {
        console.error('Could not update failed payment:', saveError);
      });
    }

    return res.status(502).json({
      message: 'Could not create the online payment order.'
    });
  }
};

export const verifyRazorpayPayment = async (req, res) => {
  const transaction = await mongoose.startSession();

  try {
    const {
      paymentId,
      orderId,
      signature,
      internalPaymentId
    } = req.body;

    if (!paymentId || !orderId || !signature || !internalPaymentId) {
      return res.status(400).json({
        message: 'Missing Razorpay verification details.'
      });
    }

    if (!mongoose.isValidObjectId(internalPaymentId)) {
      return res.status(400).json({
        message: 'Invalid internal payment reference.'
      });
    }

    const payment = await Payment.findOne({
      _id: internalPaymentId,
      therapist_id: req.therapist._id,
      gateway: 'razorpay'
    });

    if (!payment) {
      return res.status(404).json({
        message: 'Payment record not found.'
      });
    }

    if (payment.gateway_order_id !== orderId) {
      return res.status(400).json({
        message: 'Payment order does not match.'
      });
    }

    if (!verifyCheckoutSignature({
      orderId,
      paymentId,
      signature
    })) {
      return res.status(400).json({
        message: 'Invalid Razorpay payment signature.'
      });
    }

    if (
      payment.status === 'paid' &&
      payment.gateway_transaction_id !== paymentId
    ) {
      return res.status(409).json({
        message: 'This payment record has already been completed.'
      });
    }

    if (!['pending', 'failed', 'paid'].includes(payment.status)) {
      return res.status(409).json({
        message: 'This payment is no longer eligible for verification.'
      });
    }

    // Verify the transaction directly with Razorpay before changing our DB.
    const gatewayPayment = await fetchRazorpayPayment(paymentId);

    if (
      gatewayPayment.order_id !== orderId ||
      Number(gatewayPayment.amount) !== Math.round(payment.amount * 100) ||
      String(gatewayPayment.currency).toUpperCase() !== payment.currency
    ) {
      return res.status(400).json({
        message: 'Razorpay payment details do not match the recorded order.'
      });
    }

    if (gatewayPayment.status !== 'captured') {
      return res.status(409).json({
        message: 'Payment has not been captured yet.'
      });
    }

    let updatedPayment = null;

    await transaction.withTransaction(async () => {
      // Checkout and webhook may arrive together. Only the same captured
      // gateway transaction is allowed to converge on this payment record.
      await Payment.updateOne(
        {
          _id: payment._id,
          therapist_id: req.therapist._id,
          gateway: 'razorpay',
          gateway_order_id: orderId,
          status: { $in: ['pending', 'failed'] },
          $or: [
            { gateway_transaction_id: null },
            { gateway_transaction_id: paymentId }
          ]
        },
        {
          $set: {
            gateway_transaction_id: paymentId,
            gateway_signature: signature,
            status: 'paid',
            verificationSource: 'razorpay_checkout',
            paidAt: new Date()
          }
        },
        { session: transaction }
      );

      updatedPayment = await Payment.findById(payment._id)
        .session(transaction);

      if (
        !updatedPayment ||
        updatedPayment.status !== 'paid' ||
        updatedPayment.gateway_transaction_id !== paymentId
      ) {
        const error = new Error(
          'Payment state changed or conflicts with the captured transaction.'
        );
        error.statusCode = 409;
        throw error;
      }

      await fulfilPaidPayment({
        payment: updatedPayment,
        transaction,
        paidAt: updatedPayment.paidAt || new Date()
      });

      updatedPayment = await Payment.findById(payment._id)
        .session(transaction);
    });

    const fulfilmentStatus =
      updatedPayment.metadata?.fulfilmentStatus || 'not_required';

    return res.status(200).json({
      message: fulfilmentStatus === 'fulfilled'
        ? 'Payment verified and fulfilment completed.'
        : fulfilmentStatus === 'requires_recovery'
          ? 'Payment verified, but the related booking or package requires recovery.'
          : 'Payment verified successfully.',
      payment: updatedPayment,
      fulfilmentStatus,
      recoveryReason: updatedPayment.metadata?.fulfilmentReason || null
    });
  } catch (error) {
    console.error('Razorpay verification error:', error);

    return res.status(error.statusCode || 502).json({
      message: error.statusCode
        ? error.message
        : 'Could not verify the Razorpay payment.'
    });
  } finally {
    await transaction.endSession();
  }
};


// Development-only simulated payments. Never contacts a real payment gateway.
export const createDemoPayment = async (req, res) => {
  if (!demoPaymentsEnabled()) {
    return res.status(404).json({ message: 'Not found.' });
  }

  const {
    client_id,
    purpose = 'package',
    package_id,
    amount,
    currency,
    outcome
  } = req.body;

  if (!['package', 'manual'].includes(purpose)) {
    return res.status(400).json({
      message: 'Demo payments support package and manual payments only.'
    });
  }

  if (!['success', 'failure'].includes(outcome)) {
    return res.status(400).json({
      message: 'Choose a success or failure demo outcome.'
    });
  }

  if (!mongoose.isValidObjectId(client_id)) {
    return res.status(400).json({ message: 'Select a valid client.' });
  }

  const transaction = await mongoose.startSession();
  let result;

  try {
    await transaction.withTransaction(async () => {
      const client = await Client.findOne({
        _id: client_id,
        therapist_id: req.therapist._id
      }).session(transaction);

      if (!client) {
        throw Object.assign(new Error('Client not found.'), {
          statusCode: 404
        });
      }

      let packageRecord = null;
      let itemAmount;
      let normalizedCurrency;
      let packageSnapshot = null;

      if (purpose === 'package') {
        if (!mongoose.isValidObjectId(package_id)) {
          throw Object.assign(new Error('Select a valid package.'), {
            statusCode: 400
          });
        }

        packageRecord = await Package.findOne({
          _id: package_id,
          therapist_id: req.therapist._id,
          active: true
        }).session(transaction);

        if (!packageRecord) {
          throw Object.assign(new Error('Active package not found.'), {
            statusCode: 404
          });
        }

        itemAmount = Number(packageRecord.price);
        normalizedCurrency = String(
          req.therapist.currency || 'INR'
        ).toUpperCase();

        packageSnapshot = {
          name: packageRecord.name,
          sessions: packageRecord.sessions,
          validityDays: packageRecord.validityDays,
          price: packageRecord.price
        };
      } else {
        itemAmount = Number(amount);
        normalizedCurrency = String(
          currency || req.therapist.currency || 'INR'
        ).toUpperCase();
      }

      if (
        !Number.isFinite(itemAmount) ||
        itemAmount <= 0 ||
        !/^[A-Z]{3}$/.test(normalizedCurrency)
      ) {
        throw Object.assign(new Error('Invalid payment amount or currency.'), {
          statusCode: 400
        });
      }

      const platformFee = Number((itemAmount * 0.05).toFixed(2));
      const totalAmount = Number((itemAmount + platformFee).toFixed(2));

      const payment = new Payment({
        therapist_id: req.therapist._id,
        client_id: client._id,
        package_id: packageRecord?._id || null,
        purpose,
        gateway: 'demo',
        amount: totalAmount,
        platform_fee: platformFee,
        net_amount: itemAmount,
        currency: normalizedCurrency,
        status: outcome === 'success' ? 'paid' : 'failed',
        verificationSource: outcome === 'success' ? 'demo' : null,
        paidAt: outcome === 'success' ? new Date() : null,
        gateway_transaction_id: null,
        metadata: {
          paymentMethod: 'demo',
          demoPayment: true,
          demoLabel: 'DEMO PAYMENT - NO REAL MONEY',
          demoOutcome: outcome,
          ...(packageSnapshot ? { packageSnapshot } : {})
        }
      });

      if (outcome === 'success') {
        payment.gateway_transaction_id = `demo_${payment._id}`;
      }

      await payment.save({ session: transaction });

      let fulfilment = { status: 'not_required' };

      if (outcome === 'success') {
        fulfilment = await fulfilPaidPayment({
          payment,
          transaction,
          paidAt: payment.paidAt
        });
      }

      result = {
        payment: payment.toObject(),
        fulfilmentStatus: fulfilment.status,
        recoveryReason: fulfilment.reason || null
      };
    });

    return res.status(201).json({
      message: outcome === 'success'
        ? 'DEMO PAYMENT SUCCESSFUL — NO REAL MONEY WAS CHARGED.'
        : 'DEMO PAYMENT FAILED — NO REAL MONEY WAS CHARGED.',
      demo: true,
      ...result
    });
  } catch (error) {
    console.error('Demo payment error:', error);

    return res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : 'Could not process demo payment.'
    });
  } finally {
    await transaction.endSession();
  }
};

// Re-run package fulfilment to verify duplicate processing is idempotent.
export const retryDemoPaymentFulfilment = async (req, res) => {
  if (!demoPaymentsEnabled()) {
    return res.status(404).json({ message: 'Not found.' });
  }

  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: 'Invalid payment ID.' });
  }

  const transaction = await mongoose.startSession();

  try {
    let result;

    await transaction.withTransaction(async () => {
      const payment = await Payment.findOne({
        _id: req.params.id,
        therapist_id: req.therapist._id,
        gateway: 'demo',
        status: 'paid',
        purpose: 'package',
        'metadata.demoPayment': true
      }).session(transaction);

      if (!payment) {
        throw Object.assign(
          new Error('Paid demo package payment not found.'),
          { statusCode: 404 }
        );
      }

      const fulfilment = await fulfilPaidPayment({
        payment,
        transaction,
        paidAt: payment.paidAt
      });

      result = {
        payment: payment.toObject(),
        fulfilmentStatus: fulfilment.status,
        recoveryReason: fulfilment.reason || null
      };
    });

    return res.json({
      message: 'Demo package fulfilment processed safely.',
      demo: true,
      ...result
    });
  } catch (error) {
    console.error('Demo fulfilment retry error:', error);

    return res.status(error.statusCode || 500).json({
      message: error.statusCode
        ? error.message
        : 'Could not retry demo payment fulfilment.'
    });
  } finally {
    await transaction.endSession();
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
  const transaction = await mongoose.startSession();

  try {
    transaction.startTransaction();

    const existingPayment = await Payment.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    }).session(transaction);

    if (!existingPayment) {
      await transaction.abortTransaction();

      return res.status(404).json({
        message: 'Payment not found.'
      });
    }

    if (existingPayment.gateway !== 'manual') {
      await transaction.abortTransaction();

      return res.status(403).json({
        message: 'Online payments must be verified through Razorpay.'
      });
    }

    if (existingPayment.status !== 'pending') {
      await transaction.abortTransaction();

      return res.status(409).json({
        message: 'Only pending offline payments can be marked as paid.'
      });
    }

    const paidAt = new Date();

    const payment = await Payment.findOneAndUpdate(
      {
        _id: existingPayment._id,
        therapist_id: req.therapist._id,
        gateway: 'manual',
        status: 'pending'
      },
      {
        $set: {
          status: 'paid',
          verificationSource: 'manual',
          paidAt,
          paymentConfirmationStatus: 'pending'
        }
      },
      {
        new: true,
        runValidators: true,
        session: transaction
      }
    );

    if (!payment) {
      throw new Error('Payment status changed before confirmation.');
    }

    const fulfilment = await fulfilPaidPayment({
      payment,
      transaction,
      paidAt
    });

    await transaction.commitTransaction();

    // Send confirmation only to the client after payment commit.
    let paymentConfirmationSent = false;
    try {
      const emailResult = await sendManualPaymentConfirmation(
        payment,
        req.therapist
      );
      paymentConfirmationSent = Boolean(emailResult.sent);
    } catch (notificationError) {
      console.error(
        'Payment confirmation email failed:',
        notificationError.message
      );
    }

    return res.status(200).json({
      message: fulfilment.status === 'requires_recovery'
        ? 'Payment was recorded, but the related booking or package requires recovery.'
        : payment.purpose === 'package'
          ? 'Offline payment received and package activated.'
          : 'Offline payment marked as received.',
      payment,
      fulfilmentStatus: fulfilment.status,
      recoveryReason: fulfilment.reason || null,
      paymentConfirmationSent
    });
  } catch (error) {
    if (transaction.inTransaction()) {
      await transaction.abortTransaction();
    }

    console.error('Mark payment paid error:', error);

    return res.status(500).json({
      message: 'Could not update payment status.'
    });
  } finally {
    await transaction.endSession();
  }
};

export const retrySessionFollowUp = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid session ID.' });
    }

    const session = await Session.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id,
      status: 'completed',
      followUpStatus: 'pending',
      followUpSentAt: null
    });

    if (!session) {
      return res.status(409).json({
        message: 'No pending follow-up email is available for this session.'
      });
    }

    const result = await sendSessionFollowUpEmail(session, req.therapist);

    return res.status(result.sent ? 200 : 409).json({
      message: result.sent
        ? 'Follow-up email sent to the client.'
        : 'Follow-up email could not be sent. Please try again.',
      followUpEmailSent: Boolean(result.sent)
    });
  } catch (error) {
    console.error('Retry session follow-up error:', error);
    return res.status(500).json({
      message: 'Could not retry the follow-up email.'
    });
  }
};

export const retryPaymentConfirmation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid payment ID.' });
    }

    const payment = await Payment.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id,
      gateway: 'manual',
      status: 'paid',
      paymentConfirmationStatus: 'pending',
      paymentConfirmationSentAt: null
    });

    if (!payment) {
      return res.status(409).json({
        message: 'No pending payment confirmation is available.'
      });
    }

    const result = await sendManualPaymentConfirmation(
      payment,
      req.therapist
    );

    return res.status(result.sent ? 200 : 409).json({
      message: result.sent
        ? 'Payment confirmation email sent to the client.'
        : 'Payment confirmation email could not be sent. Please try again.',
      paymentConfirmationSent: Boolean(result.sent)
    });
  } catch (error) {
    console.error('Retry payment confirmation error:', error);
    return res.status(500).json({
      message: 'Could not retry the payment confirmation email.'
    });
  }
};

export const invoice = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: 'Invalid payment ID.'
      });
    }

    const payment = await Payment.findOne({
      _id: req.params.id,
      therapist_id: req.therapist._id
    })
      .populate('therapist_id', 'name email location currency')
      .populate('client_id', 'name email phone')
      .populate('session_id', 'startsAt duration');

    if (!payment) {
      return res.status(404).json({
        message: 'Payment not found.'
      });
    }

    return createInvoice(res, payment);
  } catch (error) {
    console.error('Generate invoice error:', error);

    if (!res.headersSent) {
      return res.status(500).json({
        message: 'Could not generate the payment invoice.'
      });
    }

    return res.destroy(error);
  }
};

// ==========================================
// PACKAGES
// ==========================================

export const listPackages = async (req, res) => {
  try {
    const packages = await Package.find({
      therapist_id: req.therapist._id
    }).sort({ createdAt: -1 });

    return res.json(packages);
  } catch (error) {
    console.error('List packages error:', error);
    return res.status(500).json({
      message: 'Could not load packages.'
    });
  }
};

export const createPackage = async (req, res) => {
  try {
    const {
      name,
      sessions,
      price,
      validityDays,
      description = ''
    } = req.body;

    const packageRecord = await Package.create({
      therapist_id: req.therapist._id,
      name,
      sessions,
      price,
      validityDays,
      description,
      active: true
    });

    return res.status(201).json(packageRecord);
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ message: error.message });
    }

    console.error('Create package error:', error);
    return res.status(500).json({
      message: 'Could not create package.'
    });
  }
};

export const updatePackage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid package ID.' });
    }

    const allowedFields = [
      'name', 'sessions', 'price', 'validityDays', 'description', 'active'
    ];

    const updates = {};

    for (const field of allowedFields) {
      if (Object.prototype.hasOwnProperty.call(req.body, field)) {
        updates[field] = req.body[field];
      }
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        message: 'No valid package fields were provided.'
      });
    }

    if (
      Object.prototype.hasOwnProperty.call(updates, 'active') &&
      typeof updates.active !== 'boolean'
    ) {
      return res.status(400).json({
        message: 'Active must be true or false.'
      });
    }

    const packageRecord = await Package.findOneAndUpdate(
      {
        _id: req.params.id,
        therapist_id: req.therapist._id
      },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!packageRecord) {
      return res.status(404).json({ message: 'Package not found.' });
    }

    return res.json(packageRecord);
  } catch (error) {
    if (error.name === 'ValidationError' || error.name === 'CastError') {
      return res.status(400).json({ message: error.message });
    }

    console.error('Update package error:', error);
    return res.status(500).json({
      message: 'Could not update package.'
    });
  }
};

export const deactivatePackage = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid package ID.' });
    }

    const packageRecord = await Package.findOneAndUpdate(
      {
        _id: req.params.id,
        therapist_id: req.therapist._id
      },
      { $set: { active: false } },
      { new: true, runValidators: true }
    );

    if (!packageRecord) {
      return res.status(404).json({ message: 'Package not found.' });
    }

    return res.json({
      message: 'Package deactivated. Existing client credits remain valid.',
      package: packageRecord
    });
  } catch (error) {
    console.error('Deactivate package error:', error);
    return res.status(500).json({
      message: 'Could not deactivate package.'
    });
  }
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
