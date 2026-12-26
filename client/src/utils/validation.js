export const isValidEmail = (value) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || '').trim());

export const isValidHttpUrl = (value) => {
  if (!String(value || '').trim()) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
};

export const validateRequiredText = (value, label, maxLength = 200) => {
  const text = String(value || '').trim();
  if (!text) return `${label} is required.`;
  if (text.length > maxLength) return `${label} must be ${maxLength} characters or fewer.`;
  return '';
};

export const validateFile = (file, { maxBytes = 10 * 1024 * 1024, allowedExtensions = [] } = {}) => {
  if (!file) return 'Please select a file.';
  if (file.size > maxBytes) return `File must be smaller than ${Math.round(maxBytes / (1024 * 1024))} MB.`;
  if (allowedExtensions.length) {
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (!allowedExtensions.includes(extension)) {
      return `Allowed file types: ${allowedExtensions.join(', ').toUpperCase()}.`;
    }
  }
  return '';
};
