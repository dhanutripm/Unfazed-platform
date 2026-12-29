
import Therapist from '../models/Therapist.js';
import Availability from '../models/Availability.js';
import Session from '../models/Session.js';
import Client from '../models/Client.js';
import { assertCanAddClient } from '../services/entitlementService.js';
import { bookSession } from './coreController.js';
import { makeSlug } from '../utils/slug.js';

const isValidString = (value, maxLength) =>
  typeof value === 'string' &&
  value.trim().length > 0 &&
  value.trim().length <= maxLength;

const validateStringArray = (value, maxItems = 30) =>
  Array.isArray(value) &&
  value.length <= maxItems &&
  value.every(
    item =>
      typeof item === 'string' &&
      item.trim().length > 0 &&
      item.trim().length <= 100
  );

const isValidNumber = (value, min, max) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= min &&
  value <= max;

// Update therapist profile
export async function updateProfile(req, res) {
  const body = req.body || {};
  const therapist = req.therapist;

  const allowedFields = [
    'name',
    'bio',
    'headline',
    'avatar',
    'specializations',
    'languages',
    'sessionFee',
    'experience',
    'qualifications',
    'location',
    'services',
    'isPublished'
  ];

  const submittedFields = Object.keys(body);

  if (
    submittedFields.some(field => !allowedFields.includes(field))
  ) {
    return res.status(400).json({
      message: 'One or more profile fields are not allowed.'
    });
  }

  if (submittedFields.length === 0) {
    return res.status(400).json({
      message: 'Please provide at least one profile field to update.'
    });
  }

  // Validate name.
  if (body.name !== undefined) {
    if (!isValidString(body.name, 80)) {
      return res.status(400).json({
        message: 'Name must be between 1 and 80 characters.'
      });
    }

    body.name = body.name.trim();
  }

  // Validate text fields.
  const textLimits = {
    bio: 5000,
    headline: 160,
    avatar: 2000,
    location: 160
  };

  for (const [field, maxLength] of Object.entries(textLimits)) {
    if (body[field] !== undefined) {
      if (
        typeof body[field] !== 'string' ||
        body[field].length > maxLength
      ) {
        return res.status(400).json({
          message: `Invalid ${field}. Maximum length is ${maxLength} characters.`
        });
      }

      body[field] = body[field].trim();
    }
  }

  // Validate arrays.
  if (
    body.specializations !== undefined &&
    !validateStringArray(body.specializations)
  ) {
    return res.status(400).json({
      message: 'Specializations must be an array of valid strings.'
    });
  }

  if (
    body.languages !== undefined &&
    !validateStringArray(body.languages)
  ) {
    return res.status(400).json({
      message: 'Languages must be an array of valid strings.'
    });
  }

  if (
    body.qualifications !== undefined &&
    !validateStringArray(body.qualifications)
  ) {
    return res.status(400).json({
      message: 'Qualifications must be an array of valid strings.'
    });
  }

  // Validate session fee.
  if (
    body.sessionFee !== undefined &&
    !isValidNumber(body.sessionFee, 0, 1000000)
  ) {
    return res.status(400).json({
      message: 'Session fee must be a number between 0 and 1000000.'
    });
  }

  // Validate experience.
  if (
    body.experience !== undefined &&
    (
      !Number.isInteger(body.experience) ||
      !isValidNumber(body.experience, 0, 80)
    )
  ) {
    return res.status(400).json({
      message: 'Experience must be a whole number between 0 and 80.'
    });
  }

  // Validate publication status.
  if (
    body.isPublished !== undefined &&
    typeof body.isPublished !== 'boolean'
  ) {
    return res.status(400).json({
      message: 'Publication status must be true or false.'
    });
  }

  // Validate services.
  if (body.services !== undefined) {
    if (!Array.isArray(body.services) || body.services.length > 20) {
      return res.status(400).json({
        message: 'Services must be an array containing at most 20 items.'
      });
    }

    for (const service of body.services) {
      if (
        !service ||
        typeof service !== 'object' ||
        Array.isArray(service) ||
        !isValidString(service.name, 100) ||
        (service.description !== undefined &&
          (typeof service.description !== 'string' ||
            service.description.length > 1000)) ||
        !Number.isInteger(service.duration) ||
        !isValidNumber(service.duration, 1, 480) ||
        !isValidNumber(service.price, 0, 1000000)
      ) {
        return res.status(400).json({
          message: 'Each service needs a valid name, description, duration and price.'
        });
      }
    }

    body.services = body.services.map(service => ({
      name: service.name.trim(),
      description: (service.description || '').trim(),
      duration: service.duration,
      price: service.price
    }));
  }

  // Generate a new unique slug if the therapist changes their name.
  const nameChanged =
    body.name !== undefined && body.name !== therapist.name;

  if (nameChanged) {
    let slug = makeSlug(body.name);
    const base = slug;
    let n = 1;

    while (
      await Therapist.findOne({
        slug,
        _id: { $ne: therapist._id }
      })
    ) {
      slug = `${base}-${++n}`;
    }

    therapist.slug = slug;
  }

  // Apply only validated profile fields.
  for (const field of allowedFields) {
    if (body[field] !== undefined) {
      therapist[field] = body[field];
    }
  }

  try {
    await therapist.save();

    return res.json({
      therapist: therapist
    });
  } catch (error) {
    if (error.code === 11000 && (error.keyPattern?.slug || error.keyValue?.slug)) {
      return res.status(409).json({
        message: 'Unable to create a unique profile URL. Please try again.'
      });
    }

    throw error;
  }
}

// Get a public therapist profile
export async function publicProfile(req, res) {
  const therapist = await Therapist.findOne({
    slug: req.params.slug,
    isPublished: true
  }).select('-password_hash -email');

  if (!therapist) {
    return res.status(404).json({
      message: 'Therapist not found.'
    });
  }

  return res.json({
    therapist
  });
}

// Return public scheduling information without exposing client details.
export async function publicAvailability(req, res) {
  try {
    const { from, to } = req.query;

    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    const isValidDate = value => {
      if (typeof value !== 'string' || !datePattern.test(value)) {
        return false;
      }

      const parsed = new Date(`${value}T00:00:00.000Z`);

      return !Number.isNaN(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === value;
    };

    if (!isValidDate(from) || !isValidDate(to)) {
      return res.status(400).json({
        message: 'Provide valid from and to dates in YYYY-MM-DD format.'
      });
    }

    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toDate = new Date(`${to}T00:00:00.000Z`);
    const rangeDays = (toDate - fromDate) / 86400000;

    if (rangeDays < 0 || rangeDays > 44) {
      return res.status(400).json({
        message: 'The date range must be between 1 and 45 days.'
      });
    }

    const therapist = await Therapist.findOne({
      slug: req.params.slug,
      isPublished: true
    }).select('_id');

    if (!therapist) {
      return res.status(404).json({
        message: 'Therapist not found.'
      });
    }

    const availability = await Availability.findOne({
      therapist_id: therapist._id
    }).lean();

    const timezone = availability?.timezone || 'Asia/Kolkata';

    try {
      new Intl.DateTimeFormat('en-US', {
        timeZone: timezone
      });
    } catch {
      return res.status(500).json({
        message: 'The therapist availability timezone is invalid.'
      });
    }

    // Query a wider UTC range.
    // Keep sessions from adjacent local dates because they may overlap
    // appointment slots near the beginning or end of the requested range.
    const queryStart = new Date(
      fromDate.getTime() - 2 * 86400000
    );

    const queryEnd = new Date(
      toDate.getTime() + 3 * 86400000
    );

    const sessions = await Session.find({
      therapist_id: therapist._id,
      status: { $ne: 'cancelled' },
      startsAt: {
        $gte: queryStart,
        $lt: queryEnd
      }
    })
      .select('startsAt duration -_id')
      .lean();

    const bookedSessions = sessions.map(session => ({
      startsAt: session.startsAt,
      duration: session.duration || 60
    }));

    return res.json({
      timezone,
      weekly: availability?.weekly || [],
      overrides: availability?.overrides || [],
      blockedSlots: availability?.blockedSlots || [],
      bufferMinutes: availability?.bufferMinutes ?? 0,
      durations: availability?.durations?.length
        ? availability.durations
        : [30, 45, 60, 90],
      bookedSessions
    });
  } catch (error) {
    console.error('Public availability error:', error);

    return res.status(500).json({
      message: 'Unable to load availability right now.'
    });
  }
}

// Public appointment booking
export async function publicBookSession(req, res) {
  let createdClient = null;

  try {
    const {
      name,
      email,
      phone = '',
      startsAt,
      duration,
      consent
    } = req.body || {};

    const cleanName = typeof name === 'string'
      ? name.trim()
      : '';

    const cleanEmail = typeof email === 'string'
      ? email.trim().toLowerCase()
      : '';

    const cleanPhone = typeof phone === 'string'
      ? phone.trim()
      : '';

    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({
        message: 'Enter a name between 2 and 100 characters.'
      });
    }

    if (
      cleanEmail.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        message: 'Enter a valid email address.'
      });
    }

    if (cleanPhone && !/^\d{10}$/.test(cleanPhone)) {
      return res.status(400).json({
        message: 'Phone number must contain exactly 10 digits.'
      });
    }

    if (consent !== true) {
      return res.status(400).json({
        message: 'Please accept the consent checkbox before booking.'
      });
    }

    if (
      typeof startsAt !== 'string' ||
      !/(Z|[+-]\d{2}:\d{2})$/.test(startsAt) ||
      Number.isNaN(new Date(startsAt).getTime())
    ) {
      return res.status(400).json({
        message: 'Provide a valid appointment date and time with a timezone.'
      });
    }

    if (![30, 45, 60, 90].includes(Number(duration))) {
      return res.status(400).json({
        message: 'Choose a valid session duration.'
      });
    }

    const therapist = await Therapist.findOne({
      slug: req.params.slug,
      isPublished: true
    }).select('_id');

    if (!therapist) {
      return res.status(404).json({
        message: 'Therapist not found or profile is not published.'
      });
    }

    let client = await Client.findOne({
      therapist_id: therapist._id,
      email: cleanEmail
    });

    if (client && client.status === 'inactive') {
      return res.status(409).json({
        message: 'This email belongs to an inactive client. Please contact the therapist.'
      });
    }

    // Create a new client only when one does not already exist.
    if (!client) {
      await assertCanAddClient(therapist._id);

      client = await Client.create({
        therapist_id: therapist._id,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        status: 'active',
        consent: {
          accepted: true,
          at: new Date()
        }
      });

      createdClient = client;
    }

    // Reuse the existing transactional booking and all its validation.
    let bookingStatus = 200;
    let bookingResponse = null;

    const bookingRes = {
      status(code) {
        bookingStatus = code;
        return this;
      },

      json(payload) {
        bookingResponse = payload;
        return this;
      }
    };

    await bookSession(
      {
        therapist: { _id: therapist._id },
        body: {
          client_id: client._id,
          startsAt,
          duration: Number(duration),
          type: 'Individual therapy'
        }
      },
      bookingRes
    );

    // If booking failed, remove the newly created client.
    if (bookingStatus >= 400) {
      if (createdClient) {
        await Client.deleteOne({
          _id: createdClient._id
        });
      }

      return res.status(bookingStatus).json(bookingResponse);
    }

    // Update an existing client's details only after successful booking.
    if (!createdClient) {
      client.name = cleanName;

      if (cleanPhone) {
        client.phone = cleanPhone;
      }

      client.consent = {
        accepted: true,
        at: new Date()
      };

      // Do not turn a successful booking into a failed response
      // if this optional profile update encounters an error.
      await client.save().catch(error => {
        console.error(
          'Client profile update after booking failed:',
          error
        );
      });
    }

    return res.status(bookingStatus).json(bookingResponse);
  } catch (error) {
    console.error('Public booking error:', error);

    if (createdClient) {
      await Client.deleteOne({
        _id: createdClient._id
      }).catch(cleanupError => {
        console.error('New client cleanup failed:', cleanupError);
      });
    }

    return res.status(error.status || 500).json({
      message: error.status
        ? error.message
        : 'Unable to complete your booking right now. Please try again.'
    });
  }
}
