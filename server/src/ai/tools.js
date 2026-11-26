import { v4 as uuidv4 } from 'uuid';
import { getDb } from '../db/index.js';
import { searchSimilarChunks } from '../rag/knowledgeStore.js';

export const TOOL_DECLARATIONS = [
  {
    name: 'check_availability',
    description: 'Check available 30-minute appointment time slots for a given date.',
    parameters: {
      type: 'OBJECT',
      properties: {
        date: {
          type: 'STRING',
          description: 'The target date in YYYY-MM-DD format (must be today or in the future).'
        }
      },
      required: ['date']
    }
  },
  {
    name: 'book_appointment',
    description: 'Book a confirmed sales product demo appointment for a lead.',
    parameters: {
      type: 'OBJECT',
      properties: {
        scheduledTime: {
          type: 'STRING',
          description: 'The selected slot time in ISO-8601 UTC string format (e.g. 2026-11-27T14:00:00Z).'
        },
        notes: {
          type: 'STRING',
          description: 'Notes on customer requirements or demo expectations.'
        }
      },
      required: ['scheduledTime']
    }
  },
  {
    name: 'qualify_lead',
    description: 'Record or update BANT qualification details and contact information for the lead.',
    parameters: {
      type: 'OBJECT',
      properties: {
        name: { type: 'STRING', description: 'Customer full name' },
        email: { type: 'STRING', description: 'Customer business email' },
        phone: { type: 'STRING', description: 'Customer phone number' },
        company: { type: 'STRING', description: 'Company or organization name' },
        budget: { type: 'NUMBER', description: 'Monthly budget in USD' },
        timeline: { type: 'STRING', description: 'Purchase urgency (e.g. Immediate, 1 month, 3 months, Exploring)' },
        authority: { type: 'STRING', description: 'Decision authority (e.g. Decision Maker, Influencer, Evaluator)' },
        requirements: { type: 'STRING', description: 'Key pain points and technical requirements' }
      }
    }
  },
  {
    name: 'search_knowledge_base',
    description: 'Retrieve verified information from the SalesPilot AI knowledge base.',
    parameters: {
      type: 'OBJECT',
      properties: {
        query: { type: 'STRING', description: 'The search query regarding product, pricing, features, or policies.' }
      },
      required: ['query']
    }
  }
];

/**
 * Executes a tool called by the LLM with database persistence.
 */
export async function executeTool(name, args, context) {
  const { userId, leadId } = context;
  const db = getDb();

  if (name === 'check_availability') {
    const { date } = args;
    if (!date) {
      return { error: 'Date is required in YYYY-MM-DD format.' };
    }

    // Default business hours: 9:00 AM to 5:00 PM (30 min slots)
    const baseSlots = [
      '09:00:00Z', '09:30:00Z', '10:00:00Z', '10:30:00Z',
      '11:00:00Z', '11:30:00Z', '14:00:00Z', '14:30:00Z',
      '15:00:00Z', '15:30:00Z', '16:00:00Z', '16:30:00Z'
    ];

    const requestedSlots = baseSlots.map(time => `${date}T${time}`);

    // Query existing confirmed appointments for this user/sales rep
    const booked = db.prepare(`
      SELECT scheduled_time 
      FROM appointments 
      WHERE user_id = ? AND status = 'confirmed' AND scheduled_time LIKE ?
    `).all(userId, `${date}%`);

    const bookedSet = new Set(booked.map(b => b.scheduled_time));
    const nowIso = new Date().toISOString();

    const availableSlots = requestedSlots.filter(slot => !bookedSet.has(slot) && slot > nowIso);

    return {
      date,
      availableSlotsCount: availableSlots.length,
      availableSlots: availableSlots.slice(0, 6) // Return top 6 options
    };
  }

  if (name === 'book_appointment') {
    const { scheduledTime, notes } = args;
    if (!scheduledTime) {
      return { error: 'scheduledTime is required in ISO-8601 format.' };
    }

    const nowIso = new Date().toISOString();
    if (scheduledTime <= nowIso) {
      return { error: 'Cannot book appointment in the past.' };
    }

    // Check if slot already booked
    const existing = db.prepare(`
      SELECT id FROM appointments 
      WHERE user_id = ? AND scheduled_time = ? AND status = 'confirmed'
    `).get(userId, scheduledTime);

    if (existing) {
      return { error: 'Selected time slot is already booked. Please choose another time.' };
    }

    const apptId = `apt_${uuidv4().replace(/-/g, '').slice(0, 16)}`;

    // Ensure we have a lead ID
    let currentLeadId = leadId;
    if (!currentLeadId) {
      currentLeadId = `led_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
      db.prepare(`
        INSERT INTO leads (id, user_id, name, created_at, updated_at)
        VALUES (?, ?, 'Prospective Lead', ?, ?)
      `).run(currentLeadId, userId, nowIso, nowIso);
    }

    try {
      db.prepare(`
        INSERT INTO appointments (id, lead_id, user_id, scheduled_time, duration_minutes, status, notes, created_at, updated_at)
        VALUES (?, ?, ?, ?, 30, 'confirmed', ?, ?, ?)
      `).run(apptId, currentLeadId, userId, scheduledTime, notes || 'Booked via AI Sales Agent', nowIso, nowIso);

      return {
        success: true,
        appointmentId: apptId,
        scheduledTime,
        message: 'Appointment successfully confirmed and added to calendar.'
      };
    } catch (err) {
      return { error: 'Failed to book appointment: ' + err.message };
    }
  }

  if (name === 'qualify_lead') {
    const nowIso = new Date().toISOString();
    let currentLeadId = leadId;

    if (!currentLeadId) {
      currentLeadId = `led_${uuidv4().replace(/-/g, '').slice(0, 16)}`;
      db.prepare(`
        INSERT INTO leads (id, user_id, name, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `).run(currentLeadId, userId, args.name || 'Sales Inquiry Lead', nowIso, nowIso);
    }

    const existingLead = db.prepare('SELECT * FROM leads WHERE id = ?').get(currentLeadId);
    if (!existingLead) {
      return { error: 'Lead not found.' };
    }

    const updatedName = args.name || existingLead.name;
    const updatedEmail = args.email || existingLead.email;
    const updatedPhone = args.phone || existingLead.phone;
    const updatedCompany = args.company || existingLead.company;
    const updatedBudget = args.budget !== undefined ? args.budget : existingLead.budget;
    const updatedTimeline = args.timeline || existingLead.purchase_urgency;
    const updatedAuthority = args.authority || existingLead.decision_authority;
    const updatedRequirements = args.requirements || existingLead.requirements;

    // Calculate BANT lead score deterministically
    let score = 0;
    // Budget: 30 pts
    if (updatedBudget >= 1999) score += 30;
    else if (updatedBudget >= 799) score += 25;
    else if (updatedBudget >= 299) score += 15;
    else if (updatedBudget > 0) score += 5;

    // Authority: 25 pts
    if (updatedAuthority && /decision maker|founder|cxo|vp|director|ceo|cto/i.test(updatedAuthority)) score += 25;
    else if (updatedAuthority && /influencer|lead|manager/i.test(updatedAuthority)) score += 15;
    else if (updatedAuthority) score += 5;

    // Need: 25 pts
    if (updatedRequirements && updatedRequirements.length > 20) score += 25;
    else if (updatedRequirements) score += 10;

    // Timeline: 20 pts
    if (updatedTimeline && /immediate|this month|now|urgent|1 month/i.test(updatedTimeline)) score += 20;
    else if (updatedTimeline && /quarter|3 months/i.test(updatedTimeline)) score += 10;
    else if (updatedTimeline) score += 5;

    // Qualification Status
    let status = 'New';
    if (score >= 60) status = 'Qualified';
    else if (score >= 30) status = 'Follow-up';
    else if (updatedEmail || updatedPhone) status = 'Contacted';

    db.prepare(`
      UPDATE leads 
      SET name = ?, email = ?, phone = ?, company = ?, budget = ?, 
          purchase_urgency = ?, decision_authority = ?, requirements = ?,
          lead_score = ?, qualification_status = ?, updated_at = ?
      WHERE id = ?
    `).run(
      updatedName, updatedEmail, updatedPhone, updatedCompany, updatedBudget,
      updatedTimeline, updatedAuthority, updatedRequirements,
      score, status, nowIso, currentLeadId
    );

    return {
      success: true,
      leadId: currentLeadId,
      leadScore: score,
      qualificationStatus: status
    };
  }

  if (name === 'search_knowledge_base') {
    const { query } = args;
    const results = await searchSimilarChunks(query, 3);
    return {
      query,
      resultsCount: results.length,
      facts: results.map(r => `[${r.title}]: ${r.chunkText}`)
    };
  }

  return { error: `Unknown tool: ${name}` };
}
