const jwt = require('jsonwebtoken');

function generateToken(user) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not defined in the environment variables');
  }

  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name || null,
      isAdmin: Boolean(user.isAdmin || user.is_admin || false)
    },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

module.exports = { generateToken };