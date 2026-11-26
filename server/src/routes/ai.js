import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { processConversationTurn } from '../ai/conversationEngine.js';

export const aiRouter = express.Router();

const chatTurnSchema = z.object({
  conversationId: z.string().min(1, 'conversationId is required'),
  userMessage: z.string().min(1, 'userMessage cannot be empty'),
  leadId: z.string().optional(),
  channel: z.enum(['voice', 'text']).default('voice')
});

// POST /api/ai/conversations/start - Initialize a new sales dialogue session
aiRouter.post('/conversations/start', requireAuth, (req, res) => {
  const db = getDb();
  const conversationId = `cnv_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
  const { channel, leadId } = req.body;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO conversations (id, lead_id, user_id, channel, status, started_at)
    VALUES (?, ?, ?, ?, 'active', ?)
  `).run(conversationId, leadId || null, req.user.id, channel || 'voice', nowIso);

  res.status(201).json({
    conversationId,
    status: 'active',
    startedAt: nowIso
  });
});

// POST /api/ai/chat - Process a voice or text turn with conversation memory
aiRouter.post('/chat', requireAuth, async (req, res) => {
  const parseResult = chatTurnSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  try {
    const { conversationId, userMessage, leadId, channel } = parseResult.data;
    const response = await processConversationTurn({
      conversationId,
      userId: req.user.id,
      leadId,
      userMessage,
      channel
    });

    res.status(200).json(response);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/ai/conversations/:id/messages - Retrieve full message transcript
aiRouter.get('/conversations/:id/messages', requireAuth, (req, res) => {
  const { id } = req.params;
  const db = getDb();

  // Verify conversation ownership (BOLA prevention)
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found or unauthorized.' });
  }

  const messages = db.prepare(`
    SELECT id, sender, content, timestamp 
    FROM messages 
    WHERE conversation_id = ? 
    ORDER BY timestamp ASC
  `).all(id);

  res.status(200).json({
    conversation: conv,
    messages
  });
});

// POST /api/ai/conversations/:id/end - End session & trigger analytics
aiRouter.post('/conversations/:id/end', requireAuth, (req, res) => {
  const { id } = req.params;
  const db = getDb();

  const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!conv) {
    return res.status(404).json({ error: 'Conversation not found or unauthorized.' });
  }

  const messages = db.prepare(`
    SELECT sender, content FROM messages WHERE conversation_id = ? ORDER BY timestamp ASC
  `).all(id);

  const nowIso = new Date().toISOString();
  const startTime = new Date(conv.started_at).getTime();
  const durationSeconds = Math.max(1, Math.round((new Date(nowIso).getTime() - startTime) / 1000));

  // Analyze transcript sentiment and generate summary
  let sentiment = 'neutral';
  const allText = messages.map(m => m.content).join(' ').toLowerCase();

  if (allText.includes('great') || allText.includes('perfect') || allText.includes('excellent') || allText.includes('fantastic') || allText.includes('booked') || allText.includes('excited')) {
    sentiment = 'positive';
  } else if (allText.includes('expensive') || allText.includes('bad') || allText.includes('not interested') || allText.includes('unhappy')) {
    sentiment = 'negative';
  }

  const summary = messages.length > 0
    ? `Customer engaged in ${messages.length} conversational turns. Inquired about platform capabilities, pricing tiers, and demo scheduling.`
    : 'Session initiated without transcript records.';

  const recommendedAction = sentiment === 'positive'
    ? 'Send follow-up product documentation and calendar invitation confirmation.'
    : 'Review conversation transcript and assign senior sales specialist.';

  db.prepare(`
    UPDATE conversations 
    SET status = 'completed', summary = ?, sentiment = ?, intent = 'Demo & Pricing Inquiry', 
        recommended_action = ?, duration_seconds = ?, ended_at = ?
    WHERE id = ?
  `).run(summary, sentiment, recommendedAction, durationSeconds, nowIso, id);

  res.status(200).json({
    message: 'Conversation completed successfully.',
    analytics: {
      conversationId: id,
      durationSeconds,
      sentiment,
      summary,
      recommendedAction
    }
  });
});
