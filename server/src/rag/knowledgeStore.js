import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/index.js';
import { chunkText } from './chunker.js';
import { getEmbedding } from './embedder.js';
import { cosineSimilarity } from './vectorMath.js';

export const SEED_KNOWLEDGE = [
  {
    title: 'SalesPilot AI - Product Overview & Architecture',
    category: 'features',
    content: `SalesPilot AI is an autonomous, enterprise-grade AI Sales Voice Agent platform designed to engage prospective customers, answer deep technical and commercial inquiries, qualify sales leads using validated BANT criteria, and schedule demo appointments in real time. The platform features sub-second conversational latency, contextual conversation memory, CRM database integration, and strict hallucination prevention via RAG architecture.`
  },
  {
    title: 'SalesPilot AI - Pricing & Subscription Tiers',
    category: 'pricing',
    content: `SalesPilot AI offers three transparent pricing tiers:
1. Starter Tier: $299 per month. Includes 500 voice minutes, up to 2 concurrent voice lines, basic CRM integration, and standard email support.
2. Growth Tier: $799 per month. Includes 2,000 voice minutes, 5 concurrent voice lines, advanced CRM bi-directional sync, custom RAG knowledge base ingestion, and priority 24/7 support.
3. Enterprise Tier: $1,999 per month. Includes 6,000 voice minutes, unlimited concurrent lines, custom LLM fine-tuning, dedicated solutions engineer, 99.95% uptime SLA, and SOC2/HIPAA compliance.`
  },
  {
    title: 'SalesPilot AI - Security, Privacy & Data Compliance',
    category: 'policy',
    content: `Security is central to SalesPilot AI:
- Data Protection: All audio streams and customer CRM records are encrypted using AES-256 at rest and TLS 1.3 in transit.
- Regulatory Compliance: The platform is fully GDPR compliant and SOC2 Type II certified.
- Data Privacy: Customer conversation logs and audio transcripts are never used to train third-party public foundation models. Multi-tenant isolation ensures data from one company is never accessible to another.`
  },
  {
    title: 'SalesPilot AI - Refund, Cancellation & Trial Policies',
    category: 'policy',
    content: `SalesPilot AI offers a 14-day risk-free money-back guarantee for all Starter and Growth tier subscriptions. Subscriptions can be cancelled at any time directly through the CRM dashboard with zero cancellation penalties. Enterprise annual agreements require a 30-day written cancellation notice. Free sandbox trials include 50 complimentary voice minutes.`
  },
  {
    title: 'SalesPilot AI - Implementation & Integration FAQs',
    category: 'faq',
    content: `Frequently Asked Questions:
Q: How long does onboarding and RAG setup take?
A: Standard deployment takes less than 24 hours. Knowledge base documents (PDFs, URLs, markdown, spreadsheets) can be ingested and indexed in seconds.
Q: Can SalesPilot AI schedule meetings directly on calendar services?
A: Yes, SalesPilot AI performs real-time backend calendar availability checks to prevent double-booking and confirms appointments natively with instant calendar invites sent to both parties.`
  }
];

/**
 * Ingests a new document: splits into chunks, generates embeddings, stores in SQLite.
 */
export async function ingestDocument(title, content, category = 'features') {
  if (!title || !content || !content.trim()) {
    throw new Error('Document title and content are required.');
  }

  const db = getDb();
  const docId = `doc_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();

  // 1. Insert document record
  db.prepare(`
    INSERT INTO rag_documents (id, title, content, category, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(docId, title.trim(), content.trim(), category, now);

  // 2. Chunk text
  const chunks = chunkText(content);

  // 3. Generate embeddings and store
  for (const chunk of chunks) {
    const chunkId = `emb_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
    const vector = await getEmbedding(chunk);

    db.prepare(`
      INSERT INTO rag_embeddings (id, document_id, chunk_text, embedding_json, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(chunkId, docId, chunk, JSON.stringify(vector), now);
  }

  return { docId, chunksCount: chunks.length };
}

/**
 * Performs semantic similarity search against stored chunk embeddings.
 * @param {string} query Search query string
 * @param {number} topK Maximum results to return
 * @param {number} minSimilarity Minimum cosine similarity threshold (0.0 to 1.0)
 */
export async function searchSimilarChunks(query, topK = 3, minSimilarity = 0.1) {
  if (!query || !query.trim()) {
    return [];
  }

  const db = getDb();
  const queryVector = await getEmbedding(query);

  const rows = db.prepare(`
    SELECT e.id, e.document_id, e.chunk_text, e.embedding_json, d.title, d.category
    FROM rag_embeddings e
    JOIN rag_documents d ON e.document_id = d.id
  `).all();

  const scoredResults = [];

  for (const row of rows) {
    try {
      const vector = JSON.parse(row.embedding_json);
      const similarity = cosineSimilarity(queryVector, vector);

      if (similarity >= minSimilarity) {
        scoredResults.push({
          id: row.id,
          documentId: row.document_id,
          title: row.title,
          category: row.category,
          chunkText: row.chunk_text,
          similarity: parseFloat(similarity.toFixed(4))
        });
      }
    } catch (err) {
      console.error('[RAG] Failed to parse embedding vector:', err.message);
    }
  }

  // Sort descending by similarity
  scoredResults.sort((a, b) => b.similarity - a.similarity);

  return scoredResults.slice(0, topK);
}

/**
 * Seeds default knowledge documents if table is empty.
 */
export async function seedKnowledgeBaseIfNeeded() {
  const db = getDb();
  const count = db.prepare('SELECT COUNT(*) as count FROM rag_documents').get();

  if (count && count.count === 0) {
    console.log('[RAG] Seeding default SalesPilot AI knowledge base documents...');
    for (const item of SEED_KNOWLEDGE) {
      await ingestDocument(item.title, item.content, item.category);
    }
    console.log('[RAG] Seeding completed.');
  }
}
