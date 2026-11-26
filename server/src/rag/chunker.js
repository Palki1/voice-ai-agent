/**
 * Splits document content into semantic chunks with overlapping context.
 * @param {string} text Full document text
 * @param {number} chunkSize Target word count per chunk
 * @param {number} chunkOverlap Overlapping word count between consecutive chunks
 * @returns {string[]} Array of chunk text strings
 */
export function chunkText(text, chunkSize = 150, chunkOverlap = 30) {
  if (!text || typeof text !== 'string') {
    return [];
  }

  const cleaned = text.trim();
  if (!cleaned) {
    return [];
  }

  // Tokenize by whitespace
  const words = cleaned.split(/\s+/);
  if (words.length <= chunkSize) {
    return [cleaned];
  }

  const chunks = [];
  let startIndex = 0;

  while (startIndex < words.length) {
    const chunkWords = words.slice(startIndex, startIndex + chunkSize);
    chunks.push(chunkWords.join(' '));
    startIndex += (chunkSize - chunkOverlap);

    if (startIndex + chunkOverlap >= words.length && startIndex < words.length) {
      // If remaining words are smaller than overlap, append them to the last chunk or add as final chunk
      const finalWords = words.slice(startIndex);
      if (finalWords.length > 0) {
        chunks.push(finalWords.join(' '));
      }
      break;
    }
  }

  return chunks;
}
