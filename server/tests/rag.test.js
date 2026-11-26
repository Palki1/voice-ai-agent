import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { cosineSimilarity } from '../src/rag/vectorMath.js';
import { chunkText } from '../src/rag/chunker.js';
import { ingestDocument, searchSimilarChunks, seedKnowledgeBaseIfNeeded } from '../src/rag/knowledgeStore.js';
import { getDb } from '../src/db/index.js';

describe('RAG Knowledge Base & Vector Retrieval Engine', () => {
  beforeAll(async () => {
    getDb();
    await seedKnowledgeBaseIfNeeded();
  });

  describe('Vector Math (Cosine Similarity)', () => {
    it('should return 1.0 for identical vectors', () => {
      const vecA = [0.5, 0.5, 0.5, 0.5];
      expect(cosineSimilarity(vecA, vecA)).toBeCloseTo(1.0, 4);
    });

    it('should return 0.0 for orthogonal vectors', () => {
      const vecA = [1, 0];
      const vecB = [0, 1];
      expect(cosineSimilarity(vecA, vecB)).toBe(0);
    });

    it('should return -1.0 for opposite vectors', () => {
      const vecA = [1, 2, 3];
      const vecB = [-1, -2, -3];
      expect(cosineSimilarity(vecA, vecB)).toBeCloseTo(-1.0, 4);
    });
  });

  describe('Text Chunking Engine', () => {
    it('should return a single chunk for small texts', () => {
      const text = 'This is a short enterprise sales policy description.';
      const chunks = chunkText(text, 100, 20);
      expect(chunks.length).toBe(1);
      expect(chunks[0]).toBe(text);
    });

    it('should split large text into overlapping chunks', () => {
      const longText = new Array(250).fill('word').join(' ');
      const chunks = chunkText(longText, 100, 20);
      expect(chunks.length).toBeGreaterThan(1);
    });
  });

  describe('Semantic Retrieval & Integration', () => {
    it('should retrieve accurate pricing information for pricing query', async () => {
      const results = await searchSimilarChunks('What is the price of the Starter tier?', 3);
      expect(results.length).toBeGreaterThan(0);
      const pricingResult = results.find(r => r.title.includes('Pricing') || r.chunkText.includes('$299'));
      expect(pricingResult).toBeDefined();
      expect(pricingResult.chunkText).toContain('$299');
    });

    it('should retrieve security compliance information for GDPR/SOC2 query', async () => {
      const results = await searchSimilarChunks('Is SalesPilot AI SOC2 and GDPR compliant?', 3);
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].title).toContain('Security');
      expect(results[0].chunkText).toContain('SOC2');
    });

    it('POST /api/rag/search should return semantic search results via REST', async () => {
      const res = await request(app)
        .post('/api/rag/search')
        .send({ query: 'How much does Growth tier cost?', topK: 2 });

      expect(res.status).toBe(200);
      expect(res.body.resultsCount).toBeGreaterThan(0);
      expect(res.body.results[0].chunkText).toContain('799');
    });
  });
});
