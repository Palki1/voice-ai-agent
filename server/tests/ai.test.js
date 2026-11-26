import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { getDb } from '../src/db/index.js';

describe('AI Sales Conversation Engine & Tool Calling', () => {
  let authToken;
  let testUserId;
  let otherAuthToken;

  beforeAll(async () => {
    const db = getDb();
    db.prepare('DELETE FROM users WHERE email IN (?, ?)').run('sales.agent@test.com', 'other.rep@test.com');

    // Register primary user
    const res = await request(app).post('/api/auth/register').send({
      email: 'sales.agent@test.com',
      password: 'Password123!',
      name: 'Agent Smith'
    });
    authToken = res.body.token;
    testUserId = res.body.user.id;

    // Register second user for IDOR testing
    const otherRes = await request(app).post('/api/auth/register').send({
      email: 'other.rep@test.com',
      password: 'Password123!',
      name: 'Other Rep'
    });
    otherAuthToken = otherRes.body.token;
  });

  it('should start a new conversation session', async () => {
    const res = await request(app)
      .post('/api/ai/conversations/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ channel: 'voice' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('conversationId');
    expect(res.body.status).toBe('active');
  });

  it('should process user turn and answer pricing question using RAG', async () => {
    const startRes = await request(app)
      .post('/api/ai/conversations/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ channel: 'text' });
    const convId = startRes.body.conversationId;

    const chatRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        conversationId: convId,
        userMessage: 'What are your pricing plans?'
      });

    expect(chatRes.status).toBe(200);
    expect(chatRes.body.assistantReply).toContain('$299');
    expect(chatRes.body.executedTools.some(t => t.name === 'search_knowledge_base')).toBe(true);
  });

  it('should capture lead qualification details and calculate score via tool calling', async () => {
    const startRes = await request(app)
      .post('/api/ai/conversations/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ channel: 'voice' });
    const convId = startRes.body.conversationId;

    const chatRes = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        conversationId: convId,
        userMessage: 'My name is Michael Scott from Dunder Mifflin, email is michael@dunder.com, our budget is $1000'
      });

    expect(chatRes.status).toBe(200);
    const qualTool = chatRes.body.executedTools.find(t => t.name === 'qualify_lead');
    expect(qualTool).toBeDefined();
    expect(qualTool.result.leadScore).toBeGreaterThanOrEqual(25);
  });

  it('should end conversation, calculate duration, and generate sentiment analytics', async () => {
    const startRes = await request(app)
      .post('/api/ai/conversations/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ channel: 'voice' });
    const convId = startRes.body.conversationId;

    await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ conversationId: convId, userMessage: 'That sounds perfect and fantastic!' });

    const endRes = await request(app)
      .post(`/api/ai/conversations/${convId}/end`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(endRes.status).toBe(200);
    expect(endRes.body.analytics.sentiment).toBe('positive');
    expect(endRes.body.analytics.durationSeconds).toBeGreaterThanOrEqual(0);
  });

  it('should enforce BOLA/IDOR protection: user B cannot access user A conversation messages', async () => {
    const startRes = await request(app)
      .post('/api/ai/conversations/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ channel: 'voice' });
    const convId = startRes.body.conversationId;

    // User B attempts to access User A's conversation
    const idorRes = await request(app)
      .get(`/api/ai/conversations/${convId}/messages`)
      .set('Authorization', `Bearer ${otherAuthToken}`);

    expect(idorRes.status).toBe(404);
    expect(idorRes.body.error).toContain('unauthorized');
  });
});
