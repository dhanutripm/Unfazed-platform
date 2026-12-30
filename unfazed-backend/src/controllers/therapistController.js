
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import Therapist from '../models/Therapist.js';
import Availability from '../models/Availability.js';
import Session from '../models/Session.js';
import Client from '../models/Client.js';
import Payment from '../models/Payment.js';
import {
  isRazorpayConfigured,
  getRazorpayKeyId,
  createRazorpayOrder,
  fetchRazorpayPayment,
  verifyCheckoutSignature
} from '../services/paymentService.js';
import { fulfilPaidPayment } from '../services/paymentFulfilmentService.js';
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
      $or: [
        { status: { $ne: 'pending' } },
        {
          status: 'pending',
          holdExpiresAt: { $gt: new Date() }
        }
      ],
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


// Public client registration and secure intake-link generation.
export async function publicIntakeRegistration(req, res) {
  try {
    const { name, email, phone = '' } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string'
      ? email.trim().toLowerCase()
      : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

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

    if (client?.status === 'inactive') {
      return res.status(409).json({
        message: 'This email belongs to an inactive client. Please contact the therapist.'
      });
    }

    if (!client) {
      await assertCanAddClient(therapist._id);

      try {
        client = await Client.create({
          therapist_id: therapist._id,
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          status: 'active',
          consent: {
            accepted: false,
            at: null
          }
        });
      } catch (createError) {
        // Handle two registration requests arriving for the same email.
        if (createError.code !== 11000) throw createError;

        client = await Client.findOne({
          therapist_id: therapist._id,
          email: cleanEmail
        });

        if (!client) throw createError;
      }
    } else {
      client.name = cleanName;

      if (cleanPhone) client.phone = cleanPhone;

      await client.save();
    }

    if (client.status === 'inactive') {
      return res.status(409).json({
        message: 'This email belongs to an inactive client. Please contact the therapist.'
      });
    }

    if (client.intakeSubmittedAt) {
      return res.json({
        message: 'Your intake form has already been completed.',
        intakeComplete: true
      });
    }

    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256')
      .update(token)
      .digest('hex');

    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    );

    client.intakeTokenHash = tokenHash;
    client.intakeTokenExpiresAt = expiresAt;
    await client.save();

    return res.status(201).json({
      message: 'Your secure intake link is ready.',
      intakeComplete: false,
      token,
      expiresAt
    });
  } catch (error) {
    console.error('Public intake registration error:', error);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message
      });
    }

    return res.status(500).json({
      message: 'Unable to start your intake form. Please try again.'
    });
  }
}

// Public appointment checkout: reserve a slot and create a Razorpay order.
export async function createPublicSessionPaymentOrder(req, res) {
  let payment = null;

  try {
    if (!isRazorpayConfigured()) {
      return res.status(503).json({
        message: 'Online payments are not configured yet.'
      });
    }

    const {
      name,
      email,
      phone = '',
      startsAt,
      duration,
      consent
    } = req.body || {};

    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string'
      ? email.trim().toLowerCase()
      : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';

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
        message: 'Please accept the booking terms before continuing.'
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
    }).select('_id sessionFee currency');

    if (!therapist) {
      return res.status(404).json({
        message: 'Therapist not found or profile is not published.'
      });
    }

    const client = await Client.findOne({
      therapist_id: therapist._id,
      email: cleanEmail,
      status: 'active'
    });

    if (!client) {
      return res.status(409).json({
        code: 'INTAKE_REQUIRED',
        message: 'Please complete your client intake before booking.'
      });
    }

    if (!client.intakeSubmittedAt || client.consent?.accepted !== true) {
      return res.status(409).json({
        code: 'INTAKE_REQUIRED',
        message: 'Please complete your client intake and digital consent before booking.'
      });
    }

    const sessionAmount = Number(therapist.sessionFee);
    const currency = String(therapist.currency || 'INR').toUpperCase();

    if (
      !Number.isFinite(sessionAmount) ||
      sessionAmount <= 0 ||
      !/^[A-Z]{3}$/.test(currency)
    ) {
      return res.status(400).json({
        message: 'The therapist has not configured a valid session price.'
      });
    }

    const platformFee = Number((sessionAmount * 0.05).toFixed(2));
    const totalAmount = Number((sessionAmount + platformFee).toFixed(2));

    const publicToken = randomBytes(32).toString('hex');
    const publicTokenHash = createHash('sha256')
      .update(publicToken)
      .digest('hex');

    const holdExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    payment = await Payment.create({
      therapist_id: therapist._id,
      client_id: client._id,
      purpose: 'session',
      gateway: 'razorpay',
      amount: totalAmount,
      platform_fee: platformFee,
      net_amount: sessionAmount,
      currency,
      status: 'pending',
      metadata: {
        paymentMethod: 'razorpay',
        publicCheckoutTokenHash: publicTokenHash,
        holdExpiresAt
      }
    });

    const order = await createRazorpayOrder({
      amount: totalAmount,
      currency,
      receipt: `unfazed_${payment._id}`,
      notes: {
        paymentId: String(payment._id),
        therapistId: String(therapist._id),
        clientId: String(client._id),
        purpose: 'session'
      }
    });

    payment.gateway_order_id = order.id;
    await payment.save();

    // Reuse the existing transactional booking validation.
    // The browser cannot receive the order until the slot is reserved.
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
      bookingRes,
      {
        sessionStatus: 'pending',
        paymentId: payment._id,
        holdExpiresAt
      }
    );

    if (bookingStatus >= 400) {
      payment.status = 'expired';
      await payment.save();

      return res.status(bookingStatus).json(bookingResponse);
    }

    // Update client details only after the reservation succeeds.
    client.name = cleanName;
    if (cleanPhone) client.phone = cleanPhone;

    await client.save().catch(error => {
      console.error('Public checkout client update failed:', error);
    });

    return res.status(201).json({
      message: 'Appointment temporarily reserved. Complete payment to confirm.',
      paymentId: payment._id,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: getRazorpayKeyId(),
      publicToken,
      holdExpiresAt,
      breakdown: {
        sessionAmount,
        platformFee,
        totalAmount
      }
    });
  } catch (error) {
    console.error('Public session checkout error:', error);

    if (payment) {
      payment.status = 'failed';
      await payment.save().catch(saveError => {
        console.error('Could not update failed public payment:', saveError);
      });
    }

    return res.status(502).json({
      message: 'Unable to reserve this appointment or create its payment order. Please try again.'
    });
  }
}


// Public Razorpay verification protected by the temporary checkout token.
export async function verifyPublicSessionPayment(req, res) {
  const transaction = await mongoose.startSession();

  try {
    const {
      paymentId,
      orderId,
      signature,
      internalPaymentId,
      publicToken
    } = req.body || {};

    if (
      !paymentId ||
      !orderId ||
      !signature ||
      !internalPaymentId ||
      typeof publicToken !== 'string' ||
      publicToken.length !== 64
    ) {
      return res.status(400).json({
        message: 'Missing or invalid payment verification details.'
      });
    }

    if (!mongoose.isValidObjectId(internalPaymentId)) {
      return res.status(400).json({
        message: 'Invalid payment reference.'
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

    const payment = await Payment.findOne({
      _id: internalPaymentId,
      therapist_id: therapist._id,
      purpose: 'session',
      gateway: 'razorpay'
    });

    if (!payment) {
      return res.status(404).json({
        message: 'Payment record not found.'
      });
    }

    const storedTokenHash = payment.metadata?.publicCheckoutTokenHash;

    if (
      typeof storedTokenHash !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(storedTokenHash)
    ) {
      return res.status(403).json({
        message: 'Invalid checkout authorization.'
      });
    }

    const suppliedTokenHash = createHash('sha256')
      .update(publicToken)
      .digest('hex');

    const storedHashBuffer = Buffer.from(storedTokenHash, 'hex');
    const suppliedHashBuffer = Buffer.from(suppliedTokenHash, 'hex');

    if (
      storedHashBuffer.length !== suppliedHashBuffer.length ||
      !timingSafeEqual(storedHashBuffer, suppliedHashBuffer)
    ) {
      return res.status(403).json({
        message: 'Invalid checkout authorization.'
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
        message: 'This payment has already been completed with another transaction.'
      });
    }

    if (!['pending', 'failed', 'paid'].includes(payment.status)) {
      return res.status(409).json({
        message: 'This payment is no longer eligible for verification.'
      });
    }

    // Independently verify the payment with Razorpay.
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

    let fulfilmentResult = null;

    await transaction.withTransaction(async () => {
      await Payment.updateOne(
        {
          _id: payment._id,
          therapist_id: therapist._id,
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

      let updatedPayment = await Payment.findById(payment._id)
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

      fulfilmentResult = await fulfilPaidPayment({
        payment: updatedPayment,
        transaction,
        paidAt: updatedPayment.paidAt || new Date()
      });

      updatedPayment = await Payment.findById(payment._id)
        .session(transaction);
    });

    return res.status(200).json({
      message: fulfilmentResult?.status === 'fulfilled'
        ? 'Payment verified and appointment confirmed.'
        : 'Payment verified. The appointment requires recovery.',
      paymentStatus: 'paid',
      fulfilmentStatus: fulfilmentResult?.status || 'unknown',
      recoveryReason: fulfilmentResult?.reason || null
    });
  } catch (error) {
    console.error('Public Razorpay verification error:', error);

    return res.status(error.statusCode || 502).json({
      message: error.statusCode
        ? error.message
        : 'Could not verify the Razorpay payment.'
    });
  } finally {
    await transaction.endSession();
  }
}
