'use strict';

/**
 * Accounts created with a WhatsApp or phone number have no email. The database needs a unique
 * email for every account, so such accounts get a made-up address on a domain that can never
 * receive mail (".invalid" is reserved). It is never shown to people and never emailed.
 */
const PLACEHOLDER_DOMAIN = 'phone.luckdraw.invalid';

const placeholderEmail = (number) => `${String(number).replace(/\D/g, '')}@${PLACEHOLDER_DOMAIN}`;
const isPlaceholderEmail = (email) => String(email || '').toLowerCase().endsWith(`@${PLACEHOLDER_DOMAIN}`);

module.exports = { placeholderEmail, isPlaceholderEmail };
