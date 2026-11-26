import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { initSchema } from '../src/db/index.js';

describe('Database Schema, Integrity & Constraints', () => {
  let db;

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    initSchema(db);
  });

  afterEach(() => {
    db.close();
  });

  it('should enforce Foreign Key constraints', () => {
    // Attempting to insert a lead with non-existent user_id should fail
    const stmt = db.prepare(`
      INSERT INTO leads (id, user_id, name, email, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    expect(() => {
      stmt.run('lead-1', 'non-existent-user', 'John Doe', 'john@example.com', new Date().toISOString(), new Date().toISOString());
    }).toThrow();
  });

  it('should cascade delete child records when parent user is deleted', () => {
    const now = new Date().toISOString();
    // 1. Insert user
    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('u-1', 'sales@example.com', 'hash123', 'Sales Rep', now);

    // 2. Insert lead
    db.prepare(`
      INSERT INTO leads (id, user_id, name, email, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run('l-1', 'u-1', 'Acme Corp', 'lead@acme.com', now, now);

    // 3. Verify lead exists
    const leadBefore = db.prepare('SELECT * FROM leads WHERE id = ?').get('l-1');
    expect(leadBefore).toBeDefined();
    expect(leadBefore.name).toBe('Acme Corp');

    // 4. Delete user
    db.prepare('DELETE FROM users WHERE id = ?').run('u-1');

    // 5. Verify lead is cascade deleted
    const leadAfter = db.prepare('SELECT * FROM leads WHERE id = ?').get('l-1');
    expect(leadAfter).toBeUndefined();
  });

  it('should strictly prevent double-booking for confirmed appointments on the same slot', () => {
    const now = new Date().toISOString();
    const slot = '2026-12-01T14:00:00.000Z';

    // Setup user and two leads
    db.prepare(`
      INSERT INTO users (id, email, password_hash, name, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('u-1', 'rep@example.com', 'hash', 'Rep 1', now);

    db.prepare(`
      INSERT INTO leads (id, user_id, name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)
    `).run(
      'l-1', 'u-1', 'Lead One', now, now,
      'l-2', 'u-1', 'Lead Two', now, now
    );

    // Book first appointment: succeeds
    db.prepare(`
      INSERT INTO appointments (id, lead_id, user_id, scheduled_time, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run('appt-1', 'l-1', 'u-1', slot, 'confirmed', now, now);

    // Book second appointment with same sales rep at exact same slot: MUST throw constraint violation
    expect(() => {
      db.prepare(`
        INSERT INTO appointments (id, lead_id, user_id, scheduled_time, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run('appt-2', 'l-2', 'u-1', slot, 'confirmed', now, now);
    }).toThrow();

    // If first appointment is cancelled, booking the slot again MUST now succeed
    db.prepare("UPDATE appointments SET status = 'cancelled' WHERE id = ?").run('appt-1');

    expect(() => {
      db.prepare(`
        INSERT INTO appointments (id, lead_id, user_id, scheduled_time, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run('appt-2', 'l-2', 'u-1', slot, 'confirmed', now, now);
    }).not.toThrow();

    const confirmed = db.prepare("SELECT * FROM appointments WHERE status = 'confirmed'").get();
    expect(confirmed.id).toBe('appt-2');
  });

  it('should store and retrieve RAG embeddings with high precision', () => {
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO rag_documents (id, title, content, category, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('doc-1', 'Pricing Guide', 'Enterprise tier is $999/mo', 'pricing', now);

    const testVector = [0.123456, -0.654321, 0.987654];
    db.prepare(`
      INSERT INTO rag_embeddings (id, document_id, chunk_text, embedding_json, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run('emb-1', 'doc-1', 'Enterprise tier is $999/mo', JSON.stringify(testVector), now);

    const record = db.prepare('SELECT * FROM rag_embeddings WHERE id = ?').get('emb-1');
    expect(record).toBeDefined();
    const retrievedVector = JSON.parse(record.embedding_json);
    expect(retrievedVector).toEqual(testVector);
  });
});
