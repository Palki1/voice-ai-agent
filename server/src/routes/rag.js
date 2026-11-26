import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { ingestDocument, searchSimilarChunks, seedKnowledgeBaseIfNeeded } from '../rag/knowledgeStore.js';

export const ragRouter = express.Router();

const ingestSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters long'),
  content: z.string().min(10, 'Content must be at least 10 characters long'),
  category: z.enum(['pricing', 'features', 'policy', 'faq']).default('features')
});

const searchSchema = z.object({
  query: z.string().min(2, 'Query must be at least 2 characters long'),
  topK: z.number().int().min(1).max(10).default(3)
});

// GET /api/rag/documents - List documents with chunk counts
ragRouter.get('/documents', requireAuth, (req, res) => {
  const db = getDb();
  const docs = db.prepare(`
    SELECT d.id, d.title, d.category, d.created_at, COUNT(e.id) as chunk_count
    FROM rag_documents d
    LEFT JOIN rag_embeddings e ON d.id = e.document_id
    GROUP BY d.id
    ORDER BY d.created_at DESC
  `).all();

  res.status(200).json({ documents: docs });
});

// POST /api/rag/documents - Ingest new knowledge document
ragRouter.post('/documents', requireAuth, async (req, res) => {
  const parseResult = ingestSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  try {
    const { title, content, category } = parseResult.data;
    const result = await ingestDocument(title, content, category);
    res.status(201).json({
      message: 'Document successfully ingested and indexed with vector embeddings.',
      ...result
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/rag/documents/:id - Delete document and cascade delete embeddings
ragRouter.delete('/documents/:id', requireAuth, (req, res) => {
  const { id } = req.params;
  const db = getDb();

  const doc = db.prepare('SELECT id FROM rag_documents WHERE id = ?').get(id);
  if (!doc) {
    return res.status(404).json({ error: 'Document not found.' });
  }

  db.prepare('DELETE FROM rag_documents WHERE id = ?').run(id);
  res.status(200).json({ message: 'Document and associated vector embeddings deleted.' });
});

// POST /api/rag/search - Semantic vector retrieval endpoint
ragRouter.post('/search', async (req, res) => {
  const parseResult = searchSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  try {
    const { query, topK } = parseResult.data;
    const results = await searchSimilarChunks(query, topK);
    res.status(200).json({
      query,
      resultsCount: results.length,
      results
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/rag/seed - Force initialize seed knowledge
ragRouter.post('/seed', requireAuth, async (req, res) => {
  try {
    await seedKnowledgeBaseIfNeeded();
    res.status(200).json({ message: 'Knowledge base seed verified/initialized.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
