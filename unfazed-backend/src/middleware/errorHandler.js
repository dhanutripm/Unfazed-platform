
export default function errorHandler(err, req, res, next) {
  console.error('API Error:', err);

  let status = Number(err.status || err.statusCode) || 500;

  if (status < 400 || status > 599) {
    status = 500;
  }

  let message = 'Internal server error. Please try again later.';

  if (status < 500) {
    message = err.message || 'Request failed.';
  }

  // Handle MongoDB duplicate-key errors.
  if (err.code === 11000) {
    status = 409;
    message = 'A record with this information already exists.';
  }

  // Handle Mongoose validation errors.
  if (err.name === 'ValidationError') {
    status = 400;
    message = 'Please check the submitted information.';
  }

  // Handle invalid MongoDB ObjectIds.
  if (err.name === 'CastError') {
    status = 400;
    message = 'Invalid resource identifier.';
  }

  return res.status(status).json({ message });
}
