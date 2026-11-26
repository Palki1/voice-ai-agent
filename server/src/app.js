import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config/env.js';
import { getDb } from './db/index.js';
import { authRouter } from './routes/auth.js';
import { ragRouter } from './routes/rag.js';
import { aiRouter } from './routes/ai.js';
import { leadsRouter } from './routes/leads.js';
import { appointmentsRouter } from './routes/appointments.js';
import { seedKnowledgeBaseIfNeeded } from './rag/knowledgeStore.js';

export const app = express();

// Initialize database schema and knowledge seed
getDb();
seedKnowledgeBaseIfNeeded().catch(err => console.error('[RAG Init Error]', err));

// Secure HTTP headers
app.use(helmet());

// Cookie parser for secure HttpOnly session tokens
app.use(cookieParser());

// Strict JSON body parser with size limit to prevent memory exhaustion
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// CORS configuration - strict origin matching
app.use(cors({
  origin: config.frontendUrl,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Global Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300, // limit each IP to 300 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again later.' }
});
app.use('/api/', limiter);

// Mount Auth Router
app.use('/api/auth', authRouter);

// Mount RAG Knowledge Router
app.use('/api/rag', ragRouter);

// Mount AI Conversation Router
app.use('/api/ai', aiRouter);

// Mount Leads CRM Router
app.use('/api/leads', leadsRouter);

// Mount Appointments Router
app.use('/api/appointments', appointmentsRouter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'SalesPilot AI Backend',
    version: '1.0.0'
  });
});

// Centralized error handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err.message);
  res.status(err.status || 500).json({
    error: config.nodeEnv === 'production' ? 'Internal Server Error' : err.message
  });
});
