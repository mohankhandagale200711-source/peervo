/**
 * Returns the trimmed URL if it uses http: or https: (or a safe local /uploads/ path
 * when allowRelativeUpload is true). Returns null otherwise.
 */
const sanitizeUrl = (value, { allowRelativeUpload = false } = {}) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (allowRelativeUpload && trimmed.startsWith('/uploads/') && !trimmed.includes('..')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
};

module.exports = { sanitizeUrl };
