import sanitizeHtml from 'sanitize-html';

/** Allow a small, safe subset of formatting HTML for product descriptions and policy pages. */
export function sanitizeRichText(html) {
  return sanitizeHtml(html || '', {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a'],
    allowedAttributes: { a: ['href', 'title'] },
    allowedSchemes: ['http', 'https', 'mailto', 'tel'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer nofollow' }),
    },
  });
}

/** Strip all HTML (for plain-text fields like review bodies). */
export const stripHtml = (s) => sanitizeHtml(s || '', { allowedTags: [], allowedAttributes: {} }).trim();
