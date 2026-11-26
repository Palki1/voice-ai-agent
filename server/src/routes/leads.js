import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';
import { calculateLeadScore } from '../crm/leadScorer.js';

export const leadsRouter = express.Router();

const leadSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  phone: z.string().optional(),
  company: z.string().optional(),
  business_type: z.string().optional(),
  requirements: z.string().optional(),
  budget: z.number().min(0).optional(),
  purchase_urgency: z.string().optional(),
  decision_authority: z.string().optional(),
  product_fit: z.string().optional(),
  qualification_status: z.enum(['New', 'Contacted', 'Qualified', 'Follow-up', 'Converted', 'Lost']).optional()
});

// GET /api/leads/stats/overview - Enterprise CRM metrics calculated purely from live DB
leadsRouter.get('/stats/overview', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;

  const totalLeads = db.prepare('SELECT COUNT(*) as count FROM leads WHERE user_id = ?').get(userId).count;
  const qualifiedLeads = db.prepare("SELECT COUNT(*) as count FROM leads WHERE user_id = ? AND qualification_status = 'Qualified'").get(userId).count;
  const pendingFollowups = db.prepare("SELECT COUNT(*) as count FROM leads WHERE user_id = ? AND qualification_status = 'Follow-up'").get(userId).count;
  const convertedLeads = db.prepare("SELECT COUNT(*) as count FROM leads WHERE user_id = ? AND qualification_status = 'Converted'").get(userId).count;

  const confirmedAppointments = db.prepare(`
    SELECT COUNT(*) as count FROM appointments WHERE user_id = ? AND status = 'confirmed'
  `).get(userId).count;

  const conversionRate = totalLeads > 0 ? parseFloat(((convertedLeads / totalLeads) * 100).toFixed(1)) : 0;

  // Average lead score
  const avgScoreRow = db.prepare('SELECT AVG(lead_score) as avg_score FROM leads WHERE user_id = ?').get(userId);
  const avgScore = avgScoreRow && avgScoreRow.avg_score ? Math.round(avgScoreRow.avg_score) : 0;

  res.status(200).json({
    metrics: {
      totalLeads,
      qualifiedLeads,
      pendingFollowups,
      convertedLeads,
      confirmedAppointments,
      conversionRate,
      averageLeadScore: avgScore
    }
  });
});

// GET /api/leads - List leads with search and status filtering
leadsRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const { status, search, limit = 50, offset = 0 } = req.query;

  let query = 'SELECT * FROM leads WHERE user_id = ?';
  const params = [userId];

  if (status && status !== 'All') {
    query += ' AND qualification_status = ?';
    params.push(status);
  }

  if (search) {
    query += ' AND (name LIKE ? OR email LIKE ? OR company LIKE ?)';
    const searchPattern = `%${search}%`;
    params.push(searchPattern, searchPattern, searchPattern);
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(parseInt(limit, 10), parseInt(offset, 10));

  const leads = db.prepare(query).all(...params);
  res.status(200).json({ leads });
});

// GET /api/leads/:id - Single lead detail with associated conversations and appointments
leadsRouter.get('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const { id } = req.params;

  const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(id, userId);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found or unauthorized.' });
  }

  const appointments = db.prepare('SELECT * FROM appointments WHERE lead_id = ? ORDER BY scheduled_time ASC').all(id);
  const conversations = db.prepare('SELECT * FROM conversations WHERE lead_id = ? ORDER BY started_at DESC').all(id);

  res.status(200).json({
    lead,
    appointments,
    conversations
  });
});

// POST /api/leads - Create lead with automatic deterministic scoring
leadsRouter.post('/', requireAuth, (req, res) => {
  const parseResult = leadSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  const db = getDb();
  const userId = req.user.id;
  const data = parseResult.data;

  // Calculate score and status
  const { score, status } = calculateLeadScore(data);
  const leadId = `led_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO leads (
      id, user_id, name, email, phone, company, business_type, requirements,
      budget, purchase_urgency, decision_authority, product_fit, lead_score,
      qualification_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    leadId, userId, data.name, data.email || null, data.phone || null, data.company || null,
    data.business_type || null, data.requirements || null, data.budget || 0,
    data.purchase_urgency || null, data.decision_authority || null, data.product_fit || null,
    score, status, nowIso, nowIso
  );

  const createdLead = db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
  res.status(201).json({
    message: 'Lead created successfully',
    lead: createdLead
  });
});

// PUT /api/leads/:id - Update lead with automatic score recalculation
leadsRouter.put('/:id', requireAuth, (req, res) => {
  const parseResult = leadSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  const db = getDb();
  const userId = req.user.id;
  const { id } = req.params;

  const existing = db.prepare('SELECT * FROM leads WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) {
    return res.status(404).json({ error: 'Lead not found or unauthorized.' });
  }

  const data = parseResult.data;
  const { score, status } = calculateLeadScore(data);
  const nowIso = new Date().toISOString();

  db.prepare(`
    UPDATE leads SET
      name = ?, email = ?, phone = ?, company = ?, business_type = ?,
      requirements = ?, budget = ?, purchase_urgency = ?, decision_authority = ?,
      product_fit = ?, lead_score = ?, qualification_status = ?, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    data.name, data.email || null, data.phone || null, data.company || null,
    data.business_type || null, data.requirements || null, data.budget || 0,
    data.purchase_urgency || null, data.decision_authority || null, data.product_fit || null,
    score, data.qualification_status || status, nowIso, id, userId
  );

  const updatedLead = db.prepare('SELECT * FROM leads WHERE id = ?').get(id);
  res.status(200).json({
    message: 'Lead updated successfully',
    lead: updatedLead
  });
});

// DELETE /api/leads/:id - Delete lead with BOLA check and cascade deletion
leadsRouter.delete('/:id', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const { id } = req.params;

  const existing = db.prepare('SELECT id FROM leads WHERE id = ? AND user_id = ?').get(id, userId);
  if (!existing) {
    return res.status(404).json({ error: 'Lead not found or unauthorized.' });
  }

  db.prepare('DELETE FROM leads WHERE id = ? AND user_id = ?').run(id, userId);
  res.status(200).json({ message: 'Lead deleted successfully.' });
});
