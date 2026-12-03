'use strict';

const ContactMessage = require('../models/ContactMessage');
const asyncHandler = require('../utils/asyncHandler');

/** POST /api/contact - public "Contact us" form. */
exports.submit = asyncHandler(async (req, res) => {
  const { name, email, subject, message, website } = req.body;

  // Honeypot: real users never see or fill this hidden field, bots usually do.
  // Pretend success so bots get no signal, but store nothing.
  if (website) return res.status(201).json({ ok: true, message: 'Thanks! Your message has been sent.' });

  await ContactMessage.create({
    name,
    email,
    subject,
    message,
    user: req.user ? req.user._id : undefined,
  });

  return res.status(201).json({ ok: true, message: 'Thanks! Your message has been sent. We will get back to you soon.' });
});
