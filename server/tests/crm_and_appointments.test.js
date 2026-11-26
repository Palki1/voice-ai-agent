import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';
import { getDb } from '../src/db/index.js';

describe('CRM Lead Management & Appointment Booking Engine', () => {
  let authToken;
  let userId;
  let otherAuthToken;

  beforeAll(async () => {
    const db = getDb();
    db.prepare('DELETE FROM users WHERE email IN (?, ?)').run('crm.rep1@test.com', 'crm.rep2@test.com');

    const res1 = await request(app).post('/api/auth/register').send({
      email: 'crm.rep1@test.com',
      password: 'Password123!',
      name: 'Rep One'
    });
    authToken = res1.body.token;
    userId = res1.body.user.id;

    const res2 = await request(app).post('/api/auth/register').send({
      email: 'crm.rep2@test.com',
      password: 'Password123!',
      name: 'Rep Two'
    });
    otherAuthToken = res2.body.token;
  });

  describe('Lead Management & BANT Scoring', () => {
    let createdLeadId;

    it('should create a lead and calculate deterministic BANT score', async () => {
      const res = await request(app)
        .post('/api/leads')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Sarah Connor',
          email: 'sarah@resistance.org',
          company: 'Resistance Corp',
          budget: 1999, // 30 pts
          decision_authority: 'CEO & Founder', // 25 pts
          requirements: 'Need autonomous voice assistant to qualify enterprise clients 24/7', // 25 pts
          purchase_urgency: 'Immediate / ASAP' // 20 pts
        });

      expect(res.status).toBe(201);
      expect(res.body.lead.lead_score).toBe(100);
      expect(res.body.lead.qualification_status).toBe('Qualified');
      createdLeadId = res.body.lead.id;
    });

    it('should list leads with search filtering', async () => {
      const res = await request(app)
        .get('/api/leads?search=Resistance')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.leads.length).toBe(1);
      expect(res.body.leads[0].company).toBe('Resistance Corp');
    });

    it('should calculate accurate CRM dashboard metrics from database records', async () => {
      const res = await request(app)
        .get('/api/leads/stats/overview')
        .set('Authorization', `Bearer ${authToken}`);

      expect(res.status).toBe(200);
      expect(res.body.metrics.totalLeads).toBeGreaterThanOrEqual(1);
      expect(res.body.metrics.qualifiedLeads).toBeGreaterThanOrEqual(1);
      expect(res.body.metrics.averageLeadScore).toBeGreaterThanOrEqual(60);
    });

    it('should prevent IDOR: user 2 cannot view or edit user 1 lead', async () => {
      const getRes = await request(app)
        .get(`/api/leads/${createdLeadId}`)
        .set('Authorization', `Bearer ${otherAuthToken}`);

      expect(getRes.status).toBe(404);

      const delRes = await request(app)
        .delete(`/api/leads/${createdLeadId}`)
        .set('Authorization', `Bearer ${otherAuthToken}`);

      expect(delRes.status).toBe(404);
    });
  });

  describe('Appointment Booking & Concurrency Protection', () => {
    let leadId;
    const futureDate = '2026-12-15';
    const futureSlot = `${futureDate}T14:00:00.000Z`;
    let bookedApptId;

    beforeAll(async () => {
      const leadRes = await request(app)
        .post('/api/leads')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Demo Candidate', email: 'demo@candidate.com' });
      leadId = leadRes.body.lead.id;
    });

    it('should reject booking in the past', async () => {
      const res = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          lead_id: leadId,
          scheduled_time: '2020-01-01T10:00:00.000Z'
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('past');
    });

    it('should successfully book an appointment for an open slot', async () => {
      const res = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          lead_id: leadId,
          scheduled_time: futureSlot,
          duration_minutes: 30,
          notes: 'Full technical product demo'
        });

      expect(res.status).toBe(201);
      expect(res.body.appointment.status).toBe('confirmed');
      bookedApptId = res.body.appointment.id;
    });

    it('should strictly reject double-booking for the exact same slot', async () => {
      const res = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          lead_id: leadId,
          scheduled_time: futureSlot,
          duration_minutes: 30
        });

      expect(res.status).toBe(409);
      expect(res.body.error).toContain('conflict');
    });

    it('should cancel appointment and allow re-booking the newly freed slot', async () => {
      // 1. Cancel appointment
      const cancelRes = await request(app)
        .patch(`/api/appointments/${bookedApptId}/cancel`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.appointment.status).toBe('cancelled');

      // 2. Re-book same slot now that it is cancelled: MUST SUCCEED
      const rebookRes = await request(app)
        .post('/api/appointments')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          lead_id: leadId,
          scheduled_time: futureSlot,
          duration_minutes: 30
        });

      expect(rebookRes.status).toBe(201);
      expect(rebookRes.body.appointment.status).toBe('confirmed');
    });
  });
});
