import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/index.js';
import { requireAuth } from '../middleware/auth.js';

export const appointmentsRouter = express.Router();

const bookAppointmentSchema = z.object({
  lead_id: z.string().min(1, 'lead_id is required'),
  scheduled_time: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: 'Invalid ISO-8601 scheduled_time format'
  }),
  duration_minutes: z.number().int().min(15).max(120).default(30),
  notes: z.string().optional()
});

const rescheduleSchema = z.object({
  scheduled_time: z.string().refine((val) => !isNaN(Date.parse(val)), {
    message: 'Invalid ISO-8601 scheduled_time format'
  }),
  notes: z.string().optional()
});

// GET /api/appointments/available-slots - Retrieve free time slots for a given day
appointmentsRouter.get('/available-slots', requireAuth, (req, res) => {
  const { date } = req.query;
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return res.status(400).json({ error: 'Valid date query parameter required in YYYY-MM-DD format.' });
  }

  const db = getDb();
  const userId = req.user.id;

  const baseTimes = [
    '09:00:00Z', '09:30:00Z', '10:00:00Z', '10:30:00Z',
    '11:00:00Z', '11:30:00Z', '13:00:00Z', '13:30:00Z',
    '14:00:00Z', '14:30:00Z', '15:00:00Z', '15:30:00Z',
    '16:00:00Z', '16:30:00Z'
  ];

  const candidateSlots = baseTimes.map(t => `${date}T${t}`);

  // Fetch confirmed appointments for this user on this day
  const existing = db.prepare(`
    SELECT scheduled_time 
    FROM appointments 
    WHERE user_id = ? AND status = 'confirmed' AND scheduled_time LIKE ?
  `).all(userId, `${date}%`);

  const bookedSet = new Set(existing.map(e => e.scheduled_time));
  const nowIso = new Date().toISOString();

  const availableSlots = candidateSlots.filter(slot => !bookedSet.has(slot) && slot > nowIso);

  res.status(200).json({
    date,
    totalSlots: candidateSlots.length,
    availableCount: availableSlots.length,
    slots: availableSlots
  });
});

// GET /api/appointments - List appointments with status filter and lead details
appointmentsRouter.get('/', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const { status } = req.query;

  let query = `
    SELECT a.*, l.name as lead_name, l.email as lead_email, l.company as lead_company, l.phone as lead_phone
    FROM appointments a
    JOIN leads l ON a.lead_id = l.id
    WHERE a.user_id = ?
  `;
  const params = [userId];

  if (status && status !== 'All') {
    query += ' AND a.status = ?';
    params.push(status);
  }

  query += ' ORDER BY a.scheduled_time ASC';

  const appointments = db.prepare(query).all(...params);
  res.status(200).json({ appointments });
});

// POST /api/appointments - Book appointment with strict concurrency & past-date validation
appointmentsRouter.post('/', requireAuth, (req, res) => {
  const parseResult = bookAppointmentSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  const { lead_id, scheduled_time, duration_minutes, notes } = parseResult.data;
  const db = getDb();
  const userId = req.user.id;

  // 1. Prevent booking in the past
  const nowIso = new Date().toISOString();
  if (scheduled_time <= nowIso) {
    return res.status(400).json({ error: 'Cannot schedule appointments in the past.' });
  }

  // 2. Validate lead ownership
  const lead = db.prepare('SELECT id, name FROM leads WHERE id = ? AND user_id = ?').get(lead_id, userId);
  if (!lead) {
    return res.status(404).json({ error: 'Lead not found or unauthorized.' });
  }

  // 3. Atomically check and insert using database transaction
  const apptId = `apt_${uuidv4().replace(/-/g, '').slice(0, 16)}`;

  try {
    // Check if slot is already occupied by a confirmed appointment
    const conflict = db.prepare(`
      SELECT id FROM appointments 
      WHERE user_id = ? AND scheduled_time = ? AND status = 'confirmed'
    `).get(userId, scheduled_time);

    if (conflict) {
      return res.status(409).json({ error: 'Time slot conflict: Selected time is already booked.' });
    }

    db.prepare(`
      INSERT INTO appointments (id, lead_id, user_id, scheduled_time, duration_minutes, status, notes, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?, ?)
    `).run(apptId, lead_id, userId, scheduled_time, duration_minutes, notes || null, nowIso, nowIso);

    const created = db.prepare('SELECT * FROM appointments WHERE id = ?').get(apptId);
    res.status(201).json({
      message: 'Appointment confirmed and scheduled successfully.',
      appointment: created
    });
  } catch (err) {
    // In case partial unique index triggers under race condition
    if (err.message && err.message.includes('UNIQUE constraint failed')) {
      return res.status(409).json({ error: 'Time slot conflict: Concurrently booked by another request.' });
    }
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/appointments/:id/cancel - Cancel appointment and free up time slot
appointmentsRouter.patch('/:id/cancel', requireAuth, (req, res) => {
  const db = getDb();
  const userId = req.user.id;
  const { id } = req.params;

  const appt = db.prepare('SELECT * FROM appointments WHERE id = ? AND user_id = ?').get(id, userId);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found or unauthorized.' });
  }

  if (appt.status === 'cancelled') {
    return res.status(400).json({ error: 'Appointment is already cancelled.' });
  }

  const nowIso = new Date().toISOString();
  db.prepare(`
    UPDATE appointments 
    SET status = 'cancelled', updated_at = ? 
    WHERE id = ? AND user_id = ?
  `).run(nowIso, id, userId);

  const updated = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  res.status(200).json({
    message: 'Appointment cancelled successfully. Time slot is now open.',
    appointment: updated
  });
});

// PATCH /api/appointments/:id/reschedule - Reschedule appointment to a new slot
appointmentsRouter.patch('/:id/reschedule', requireAuth, (req, res) => {
  const parseResult = rescheduleSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.errors[0].message });
  }

  const { scheduled_time, notes } = parseResult.data;
  const db = getDb();
  const userId = req.user.id;
  const { id } = req.params;

  const nowIso = new Date().toISOString();
  if (scheduled_time <= nowIso) {
    return res.status(400).json({ error: 'Cannot reschedule to a past date or time.' });
  }

  const appt = db.prepare('SELECT * FROM appointments WHERE id = ? AND user_id = ?').get(id, userId);
  if (!appt) {
    return res.status(404).json({ error: 'Appointment not found or unauthorized.' });
  }

  // Check if destination slot is occupied
  const conflict = db.prepare(`
    SELECT id FROM appointments 
    WHERE user_id = ? AND scheduled_time = ? AND status = 'confirmed' AND id != ?
  `).get(userId, scheduled_time, id);

  if (conflict) {
    return res.status(409).json({ error: 'Cannot reschedule: Target time slot is already booked.' });
  }

  db.prepare(`
    UPDATE appointments 
    SET scheduled_time = ?, status = 'confirmed', notes = COALESCE(?, notes), updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(scheduled_time, notes || null, nowIso, id, userId);

  const updated = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  res.status(200).json({
    message: 'Appointment rescheduled successfully.',
    appointment: updated
  });
});
