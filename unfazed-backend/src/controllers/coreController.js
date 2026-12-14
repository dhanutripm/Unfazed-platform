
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

const TIME_ZONE = 'Asia/Kolkata';

function getLocalDateParts(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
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

function getLocalTimeMinutes(date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date);

  const hour = Number(parts.find(p => p.type === 'hour').value);
  const minute = Number(parts.find(p => p.type === 'minute').value);

  return hour * 60 + minute;
}

function getLocalWeekday(date) {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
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

function getAvailabilityDateKey(value) {
  return getLocalDateParts(new Date(value)).date;
}

// ==========================================
// CLIENT MANAGEMENT
// ==========================================

export const listClients = async (req, res) => {
  res.json(
    await Client.find({
      therapist_id: req.therapist._id
    }).sort({ createdAt: -1 })
  );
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

    // Check the subscription limit when reactivating an inactive client.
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
  try {
    const {
      startsAt,
      duration = 60,
      client_id,
      type = 'Individual therapy'
    } = req.body;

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

    const now = new Date();

    if (start <= now) {
      return res.status(400).json({
        message: 'You have selected a past date or time. Please choose a future appointment slot.'
      });
    }

    const sessionDuration = Number(duration);

    if (
      !Number.isFinite(sessionDuration) ||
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

    const availability = await Availability.findOne({
      therapist_id: therapistId
    });

    if (!availability) {
      return res.status(400).json({
        message: 'Please set and save your weekly availability before booking appointments.'
      });
    }

    const localDate = getLocalDateParts(start).date;
    const weekday = getLocalWeekday(start);
    const appointmentStart = getLocalTimeMinutes(start);
    const appointmentEnd = appointmentStart + sessionDuration;

    const specialDate = (availability.overrides || []).find(
      item => getAvailabilityDateKey(item.date) === localDate
    );

    if (specialDate?.blocked) {
      return res.status(400).json({
        message: `The therapist is not available on ${localDate}. This date has been blocked.`
      });
    }

    const workingHours = specialDate
      ? specialDate
      : (availability.weekly || []).find(
          item => Number(item.day) === weekday
        );

    if (!workingHours) {
      const dayName = new Intl.DateTimeFormat('en-IN', {
        timeZone: TIME_ZONE,
        weekday: 'long'
      }).format(start);

      return res.status(400).json({
        message: `The therapist is not available on ${dayName}, ${localDate}. Please choose another day.`
      });
    }

    const openingTime = workingHours.start;
    const closingTime = workingHours.end;

    if (!openingTime || !closingTime || openingTime >= closingTime) {
      return res.status(400).json({
        message: 'The therapist has invalid working hours for this date. Please contact the therapist.'
      });
    }

    const openingMinutes =
      Number(openingTime.slice(0, 2)) * 60 +
      Number(openingTime.slice(3, 5));

    const closingMinutes =
      Number(closingTime.slice(0, 2)) * 60 +
      Number(closingTime.slice(3, 5));

    if (
      appointmentStart < openingMinutes ||
      appointmentStart >= closingMinutes
    ) {
      return res.status(400).json({
        message: `The therapist is not available at this time. Working hours are ${openingTime} to ${closingTime}.`
      });
    }

    if (appointmentEnd > closingMinutes) {
      return res.status(400).json({
        message: `This appointment finishes after the therapist's working hours. Working hours end at ${closingTime}. Please choose an earlier time or shorter duration.`
      });
    }

    const allowedDurations = availability.durations?.length
      ? availability.durations.map(Number)
      : [30, 45, 60];

    if (!allowedDurations.includes(sessionDuration)) {
      return res.status(400).json({
        message: `This duration is not available. Choose one of these durations: ${allowedDurations.join(', ')} minutes.`
      });
    }

    const bufferMinutes = Math.max(
      0,
      Number(availability.bufferMinutes) || 0
    );

    const end = new Date(
      start.getTime() + sessionDuration * 60000
    );

    const searchEnd = new Date(
      end.getTime() + bufferMinutes * 60000
    );

    const existingSessions = await Session.find({
      therapist_id: therapistId,
      status: { $ne: 'cancelled' },
      startsAt: { $lt: searchEnd }
    });

    const clash = existingSessions.find(session => {
      const existingStart = new Date(session.startsAt);
      const existingDuration = Number(session.duration) || 60;

      const existingEnd = new Date(
        existingStart.getTime() + existingDuration * 60000
      );

      const candidateStartWithBuffer = new Date(
        start.getTime() - bufferMinutes * 60000
      );

      const existingEndWithBuffer = new Date(
        existingEnd.getTime() + bufferMinutes * 60000
      );

      return (
        existingStart < searchEnd &&
        existingEndWithBuffer > start &&
        existingStart < end ||
        (
          existingStart < end &&
          existingEnd > candidateStartWithBuffer
        )
      );
    });

    if (clash) {
      return res.status(409).json({
        message: 'This appointment time is already booked or conflicts with the required buffer time. Please choose another slot.'
      });
    }

    const session = await Session.create({
      therapist_id: therapistId,
      client_id,
      startsAt: start,
      duration: sessionDuration,
      type,
      status: 'booked',
      timezone: TIME_ZONE
    });

    // Send confirmation email after a successful booking.
    if (client.email) {
      const formattedDate = new Intl.DateTimeFormat('en-IN', {
        timeZone: TIME_ZONE,
        dateStyle: 'long'
      }).format(start);

      const formattedTime = new Intl.DateTimeFormat('en-IN', {
        timeZone: TIME_ZONE,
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

    res.status(201).json({
      message: 'Appointment booked successfully.',
      session
    });
  } catch (error) {
    console.error('Booking error:', error);

    res.status(500).json({
      message: 'Could not book appointment. Please try again.'
    });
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
      bufferMinutes = 0,
      durations
    } = req.body;

    if (
      !Array.isArray(weekly) ||
      !Array.isArray(overrides) ||
      !Array.isArray(durations)
    ) {
      return res.status(400).json({
        message: 'Invalid availability data.'
      });
    }

    const isValidTime = value =>
      typeof value === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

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
      if (
        typeof item?.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(item.date)
      ) {
        return res.status(400).json({
          message: 'Please enter a valid special date.'
        });
      }

      const parsedDate = new Date(`${item.date}T00:00:00.000Z`);

      if (
        Number.isNaN(parsedDate.getTime()) ||
        parsedDate.toISOString().slice(0, 10) !== item.date
      ) {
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
      { therapist_id: req.therapist._id },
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
          bufferMinutes: buffer,
          durations: validDurations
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
  const a = await Availability.findOne({
    therapist_id: req.therapist._id
  });

  res.json(a || {
    weekly: [],
    overrides: [],
    bufferMinutes: 0,
    durations: [30, 45, 60]
  });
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

    // Unfazed platform fee: 5%
    const platformFee = Number((sessionAmount * 0.05).toFixed(2));

    // Total amount payable by the client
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

// List all therapist payments
export const listPayments = async (req, res) => {
  res.json(
    await Payment.find({
      therapist_id: req.therapist._id
    }).sort({ createdAt: -1 })
  );
};

// Mark a pending payment as paid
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
