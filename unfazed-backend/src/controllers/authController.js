
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import nodemailer from 'nodemailer';

import Therapist from '../models/Therapist.js';
import { makeSlug } from '../utils/slug.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  return secret || null;
};

const tokenFor = (id) => {
  const secret = getJwtSecret();

  if (!secret) {
    throw new Error('JWT_SECRET is not configured.');
  }

  return jwt.sign(
    { id: String(id) },
    secret,
    {
      expiresIn: '7d',
      algorithm: 'HS256'
    }
  );
};

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});

const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);

// Register a new therapist
 export async function register(req, res) {
  if (!getJwtSecret()) {
    console.error('JWT_SECRET is not configured.');

    return res.status(500).json({
      message: 'Authentication service is not configured.'
    });
  }

  const { name, email, password } = req.body || {};
  if (
    typeof name !== 'string' ||
    typeof email !== 'string' ||
    typeof password !== 'string'
  ) {
    return res.status(400).json({
      message: 'Please provide a valid name, email and password.'
    });
  }

  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (
    !normalizedName ||
    normalizedName.length > 80 ||
    !normalizedEmail ||
    normalizedEmail.length > 254 ||
    !EMAIL_REGEX.test(normalizedEmail) ||
    password.length < 8 ||
    password.length > 128
  ) {
    return res.status(400).json({
      message: 'Name, valid email and password (8–128 characters) are required.'
    });
  }

  const existingTherapist = await Therapist.findOne({
    email: normalizedEmail
  });

  if (existingTherapist) {
    return res.status(409).json({
      message: 'Email already registered.'
    });
  }

  let slug = makeSlug(normalizedName);
  const base = slug;
  let n = 1;

  while (await Therapist.findOne({ slug })) {
    slug = `${base}-${++n}`;
  }

  try {
    const therapist = await Therapist.create({
      name: normalizedName,
      email: normalizedEmail,
      password_hash: await bcrypt.hash(password, 12),
      slug
    });

    return res.status(201).json({
      token: tokenFor(therapist._id),
      therapist: therapist.toJSON()
    });
  } catch (error) {
    if (error.code === 11000) {
      if (error.keyPattern?.email || error.keyValue?.email) {
        return res.status(409).json({
          message: 'Email already registered.'
        });
      }

      if (error.keyPattern?.slug || error.keyValue?.slug) {
        return res.status(409).json({
          message: 'Unable to create a unique profile URL. Please try again.'
        });
      }
    }

    throw error;
  }
}

// Login an existing therapist
 export async function login(req, res) {
  if (!getJwtSecret()) {
    console.error('JWT_SECRET is not configured.');

    return res.status(500).json({
      message: 'Authentication service is not configured.'
    });
  }

  const { email, password } = req.body || {};
  if (
    typeof email !== 'string' ||
    typeof password !== 'string'
  ) {
    return res.status(400).json({
      message: 'Please provide your email and password.'
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (
    !normalizedEmail ||
    normalizedEmail.length > 254 ||
    !EMAIL_REGEX.test(normalizedEmail) ||
    password.length < 8 ||
    password.length > 128
  ) {
    return res.status(400).json({
      message: 'Please enter a valid email and password (8–128 characters).'
    });
  }

  const therapist = await Therapist.findOne({
    email: normalizedEmail
  }).select('+password_hash');

  if (
    !therapist ||
    !(await bcrypt.compare(password, therapist.password_hash))
  ) {
    return res.status(401).json({
      message: 'Invalid email or password'
    });
  }

  return res.json({
    token: tokenFor(therapist._id),
    therapist: therapist.toJSON()
  });
}

// Get the currently authenticated therapist
export async function me(req, res) {
  return res.json({
    therapist: req.therapist
  });
}

// Request a password reset email
export async function forgotPassword(req, res) {
  const { email } = req.body || {};

  const genericMessage =
    'If an account exists with this email, a password reset link will be sent.';

  if (
    typeof email !== 'string' ||
    !email.trim() ||
    email.trim().length > 254 ||
    !EMAIL_REGEX.test(email.trim())
  ) {
    return res.status(200).json({
      message: genericMessage
    });
  }

  const normalizedEmail = email.trim().toLowerCase();

  const therapist = await Therapist.findOne({
    email: normalizedEmail
  });

  if (!therapist) {
    return res.status(200).json({
      message: genericMessage
    });
  }

  const resetToken = crypto.randomBytes(32).toString('hex');

  const hashedToken = crypto
    .createHash('sha256')
    .update(resetToken)
    .digest('hex');

  therapist.passwordResetToken = hashedToken;
  therapist.passwordResetExpires = new Date(
    Date.now() + 15 * 60 * 1000
  );

  await therapist.save();

  const clientUrl = (process.env.CLIENT_URL || '').split(',')[0].trim();

  if (!clientUrl) {
    therapist.passwordResetToken = undefined;
    therapist.passwordResetExpires = undefined;
    await therapist.save();

    return res.status(500).json({
      message: 'Unable to send the password reset email. Please try again later.'
    });
  }

  const resetUrl =
    `${clientUrl.replace(/\/+$/, '')}/reset-password/${resetToken}`;

  try {
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || process.env.SMTP_USER,
      to: therapist.email,
      subject: 'Reset your Unfazed password',
      text: `Hello ${therapist.name},

We received a request to reset your Unfazed password.

Open this link to create a new password:
${resetUrl}

This link expires in 15 minutes. If you did not request this, you can ignore this email.`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: auto; padding: 24px; color: #343039;">
          <h2>Reset your Unfazed password</h2>
          <p>Hello ${escapeHtml(therapist.name)},</p>
          <p>We received a request to reset your password.</p>
          <p>
            <a href="${resetUrl}"
               style="display: inline-block; padding: 12px 22px; background: #343039; color: white; text-decoration: none; border-radius: 6px;">
              Reset Password
            </a>
          </p>
          <p>This link expires in 15 minutes.</p>
          <p>If you did not request this, you can safely ignore this email.</p>
          <p>— Team Unfazed</p>
        </div>
      `
    });

    return res.status(200).json({
      message: genericMessage
    });
  } catch (error) {
    therapist.passwordResetToken = undefined;
    therapist.passwordResetExpires = undefined;
    await therapist.save();

    console.error('Password reset email error:', error);

    return res.status(500).json({
      message: 'Unable to send the password reset email. Please try again later.'
    });
  }
}

// Set a new password using the reset link
export async function resetPassword(req, res) {
  const { token } = req.params || {};
  const { password } = req.body || {};

  if (
    typeof password !== 'string' ||
    password.length < 8 ||
    password.length > 128
  ) {
    return res.status(400).json({
      message: 'Password must be between 8 and 128 characters long.'
    });
  }

  if (
    typeof token !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    return res.status(400).json({
      message: 'Invalid or expired reset link.'
    });
  }

  const hashedToken = crypto
    .createHash('sha256')
    .update(token)
    .digest('hex');

  const therapist = await Therapist.findOne({
    passwordResetToken: hashedToken,
    passwordResetExpires: { $gt: new Date() }
  }).select('+passwordResetToken +passwordResetExpires');

  if (!therapist) {
    return res.status(400).json({
      message: 'This password reset link is invalid or has expired.'
    });
  }

  therapist.password_hash = await bcrypt.hash(password, 12);
  therapist.passwordResetToken = undefined;
  therapist.passwordResetExpires = undefined;

  await therapist.save();

  return res.status(200).json({
    message: 'Your password has been reset successfully. You can now log in.'
  });
}
