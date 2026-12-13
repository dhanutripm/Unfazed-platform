
import Therapist from '../models/Therapist.js';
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
