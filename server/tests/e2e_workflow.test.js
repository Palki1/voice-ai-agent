import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { getDb } from '../src/db/index.js';
import { seedKnowledgeBaseIfNeeded } from '../src/rag/knowledgeStore.js';

describe('SalesPilot AI - Full End-to-End Sales Agent Workflow', () => {
  let authToken;
  let repUser;
  let conversationId;
  let leadId;
  const demoDate = '2026-12-20';
  const demoSlot = `${demoDate}T15:00:00.000Z`;

  beforeAll(async () => {
    const db = getDb();
    await seedKnowledgeBaseIfNeeded();
    db.prepare('DELETE FROM users WHERE email = ?').run('e2e.rep@fortivex.com');

    // 1. Authenticate Sales Rep
    const regRes = await request(app).post('/api/auth/register').send({
      email: 'e2e.rep@fortivex.com',
      password: 'EnterprisePassword123!',
      name: 'Jessica Pearson'
    });
    authToken = regRes.body.token;
    repUser = regRes.body.user;
  });

  it('Step 1: Customer opens website and starts voice sales session', async () => {
    const res = await request(app)
      .post('/api/ai/conversations/start')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ channel: 'voice' });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('conversationId');
    conversationId = res.body.conversationId;
  });

  it('Step 2: Customer provides identity and business requirements', async () => {
    const res = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        conversationId,
        userMessage: 'Hello, I am Thomas Crown, CEO of Crown Financial. My email is thomas@crown.com. We need automated voice qualification for 5,000 monthly calls.'
      });

    expect(res.status).toBe(200);
    expect(res.body.assistantReply).toBeDefined();

    // Verify qualification tool executed and lead was created
    const qualTool = res.body.executedTools.find(t => t.name === 'qualify_lead');
    expect(qualTool).toBeDefined();
    expect(qualTool.result.leadScore).toBeGreaterThanOrEqual(25);
    leadId = qualTool.result.leadId;
  });

  it('Step 3: Customer asks for pricing and RAG retrieves verified tier costs', async () => {
    const res = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        conversationId,
        userMessage: 'What are your enterprise pricing options?'
      });

    expect(res.status).toBe(200);
    // Verifies RAG fact injection
    expect(res.body.assistantReply).toContain('$1,999');
    expect(res.body.ragContextUsed).toBe(true);
  });

  it('Step 4: Customer confirms budget and urgency, boosting BANT score', async () => {
    const res = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        conversationId,
        leadId,
        userMessage: 'Our budget is $2000 per month and we need immediate deployment this month.'
      });

    expect(res.status).toBe(200);
    const qualTool = res.body.executedTools.find(t => t.name === 'qualify_lead');
    expect(qualTool).toBeDefined();
    expect(qualTool.result.leadScore).toBeGreaterThanOrEqual(60);
    expect(qualTool.result.qualificationStatus).toBe('Qualified');
  });

  it('Step 5: Customer requests demo and AI checks live calendar availability', async () => {
    const res = await request(app)
      .post('/api/ai/chat')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        conversationId,
        userMessage: `Can we schedule a product demo for ${demoDate}?`
      });

    expect(res.status).toBe(200);
    const availTool = res.body.executedTools.find(t => t.name === 'check_availability');
    expect(availTool).toBeDefined();
    expect(availTool.result.availableSlotsCount).toBeGreaterThan(0);
  });

  it('Step 6: Customer selects slot and backend confirms appointment atomically', async () => {
    const bookRes = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        lead_id: leadId,
        scheduled_time: demoSlot,
        duration_minutes: 30,
        notes: 'Thomas Crown Enterprise Demo'
      });

    expect(bookRes.status).toBe(201);
    expect(bookRes.body.appointment.status).toBe('confirmed');
  });

  it('Step 7: Session ends and generates sentiment analytics and call summary', async () => {
    const endRes = await request(app)
      .post(`/api/ai/conversations/${conversationId}/end`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(endRes.status).toBe(200);
    expect(endRes.body.analytics).toHaveProperty('summary');
    expect(endRes.body.analytics).toHaveProperty('durationSeconds');
  });

  it('Step 8: CRM Executive Dashboard updates with verified live records', async () => {
    const dashRes = await request(app)
      .get('/api/leads/stats/overview')
      .set('Authorization', `Bearer ${authToken}`);

    expect(dashRes.status).toBe(200);
    expect(dashRes.body.metrics.totalLeads).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.metrics.qualifiedLeads).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.metrics.confirmedAppointments).toBeGreaterThanOrEqual(1);
  });
});
