import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let dbInstance = null;

export function getDb(customPath = null) {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = customPath || config.databasePath;

  // If in-memory, initialize immediately
  if (dbPath === ':memory:') {
    dbInstance = new DatabaseSync(':memory:');
    initSchema(dbInstance);
    return dbInstance;
  }

  // Ensure target directory exists for file-based database
  const absolutePath = path.isAbsolute(dbPath) ? dbPath : path.resolve(__dirname, '../../', dbPath);
  const dir = path.dirname(absolutePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  dbInstance = new DatabaseSync(absolutePath);
  initSchema(dbInstance);
  return dbInstance;
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

export function initSchema(db) {
  // Enforce foreign key constraints and set busy timeout
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  
  // Note: PRAGMA journal_mode is set for file-backed databases
  try {
    db.exec('PRAGMA journal_mode = WAL;');
  } catch (err) {
    // WAL mode not applicable to in-memory databases
  }

  // 1. Users table (for authentication & multi-tenant isolation)
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'sales_rep',
      created_at TEXT NOT NULL
    );
  `);

  // 2. Leads table (CRM records with deterministic BANT qualification scores)
  db.exec(`
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      company TEXT,
      business_type TEXT,
      requirements TEXT,
      budget REAL,
      purchase_urgency TEXT,
      decision_authority TEXT,
      product_fit TEXT,
      lead_score INTEGER NOT NULL DEFAULT 0,
      qualification_status TEXT NOT NULL DEFAULT 'New',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_leads_user_id ON leads(user_id);
    CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(qualification_status);
  `);

  // 3. Appointments table with double-booking prevention constraint
  db.exec(`
    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      lead_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 30,
      status TEXT NOT NULL DEFAULT 'confirmed',
      notes TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_appointments_user_id ON appointments(user_id);
    CREATE INDEX IF NOT EXISTS idx_appointments_lead_id ON appointments(lead_id);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_no_double_booking 
      ON appointments(user_id, scheduled_time) 
      WHERE status = 'confirmed';
  `);

  // 4. Conversations table (Voice/Text sessions and post-call analytics)
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id TEXT PRIMARY KEY,
      lead_id TEXT,
      user_id TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'voice',
      status TEXT NOT NULL DEFAULT 'active',
      summary TEXT,
      sentiment TEXT,
      intent TEXT,
      qualification_summary TEXT,
      recommended_action TEXT,
      duration_seconds INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      ended_at TEXT,
      FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE SET NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
    CREATE INDEX IF NOT EXISTS idx_conversations_lead_id ON conversations(lead_id);
  `);

  // 5. Messages table (Live transcripts of user & AI turns)
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      sender TEXT NOT NULL,
      content TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages(conversation_id);
  `);

  // 6. RAG Knowledge Base Documents
  db.exec(`
    CREATE TABLE IF NOT EXISTS rag_documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      category TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // 7. RAG Vector Embeddings (Semantic chunks with high-dimensional vectors)
  db.exec(`
    CREATE TABLE IF NOT EXISTS rag_embeddings (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL,
      chunk_text TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (document_id) REFERENCES rag_documents(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_rag_embeddings_document_id ON rag_embeddings(document_id);
  `);

  return db;
}
