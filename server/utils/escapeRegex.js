/**
 * Escapes special RegExp characters so user search strings are matched literally
 * inside MongoDB $regex / JS RegExp queries without throwing syntax errors.
 */
const escapeRegex = (value = '') => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = { escapeRegex };
