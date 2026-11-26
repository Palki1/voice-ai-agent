import { GoogleGenerativeAI } from '@google/generative-ai';
import { config } from '../config/env.js';

const DIMENSIONS = 768;

function withTimeout(promise, ms = 2500) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout after ${ms}ms`)), ms))
  ]);
}

/**
 * Deterministic local semantic projection generator (768 dimensions).
 * Uses character n-gram rolling hash and token frequency projections with L2 normalization.
 * Used for offline testing, CI/CD, and zero-downtime fallback.
 */
function generateLocalSemanticVector(text) {
  const vector = new Float32Array(DIMENSIONS);
  const normalized = text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ');
  const words = normalized.split(/\s+/).filter(Boolean);

  if (words.length === 0) {
    return Array.from(vector);
  }

  // Project words and character 3-grams into 768-dimensional space
  words.forEach((word) => {
    let hash = 0;
    for (let i = 0; i < word.length; i++) {
      hash = ((hash << 5) - hash) + word.charCodeAt(i);
      hash |= 0;
    }
    const idx = Math.abs(hash) % DIMENSIONS;
    vector[idx] += 1.0;

    for (let i = 0; i <= word.length - 3; i++) {
      const sub = word.slice(i, i + 3);
      let subHash = 5381;
      for (let j = 0; j < sub.length; j++) {
        subHash = ((subHash << 5) + subHash) + sub.charCodeAt(j);
      }
      const subIdx = Math.abs(subHash) % DIMENSIONS;
      vector[subIdx] += 0.5;
    }
  });

  // Apply L2 Normalization so magnitude = 1.0
  let norm = 0;
  for (let i = 0; i < DIMENSIONS; i++) {
    norm += vector[i] * vector[i];
  }
  norm = Math.sqrt(norm);

  if (norm > 0) {
    for (let i = 0; i < DIMENSIONS; i++) {
      vector[i] /= norm;
    }
  }

  return Array.from(vector);
}

/**
 * Generates an embedding vector for a piece of text.
 * @param {string} text 
 * @returns {Promise<number[]>} 768-dimensional float array
 */
export async function getEmbedding(text) {
  if (!text || typeof text !== 'string' || !text.trim()) {
    return new Array(DIMENSIONS).fill(0);
  }

  if (config.geminiApiKey && config.geminiApiKey.length > 20 && config.geminiApiKey !== 'mock_key_until_configured') {
    try {
      const genAI = new GoogleGenerativeAI(config.geminiApiKey);
      const model = genAI.getGenerativeModel({ model: 'text-embedding-004' });
      const result = await withTimeout(model.embedContent(text), 2500);
      if (result && result.embedding && Array.isArray(result.embedding.values)) {
        return result.embedding.values;
      }
    } catch (err) {
      // Gracefully fall back to local semantic vector
    }
  }

  return generateLocalSemanticVector(text);
}
