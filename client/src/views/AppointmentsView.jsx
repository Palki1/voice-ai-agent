import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { Calendar, Clock, Plus, X, CheckCircle2, RotateCw, XCircle, ShieldCheck } from 'lucide-react';

export default function AppointmentsView() {
  const [appointments, setAppointments] = useState([]);
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(() => {
    const tomorrow = new Date(Date.now() + 86400000);
    return tomorrow.toISOString().split('T')[0];
  });
  const [availableSlots, setAvailableSlots] = useState([]);
  const [showBookModal, setShowBookModal] = useState(false);
  const [rescheduleAppt, setRescheduleAppt] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Booking Form State
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    fetchAppointments();
    fetchLeads();
  }, []);

  useEffect(() => {
    if (selectedDate) {
      fetchAvailableSlots(selectedDate);
    }
  }, [selectedDate]);

  const fetchAppointments = async () => {
    try {
      setLoading(true);
      const res = await api.get('/appointments');
      setAppointments(res.data.appointments || []);
    } catch (err) {
      console.error('Failed to load appointments:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchLeads = async () => {
    try {
      const res = await api.get('/leads');
      setLeads(res.data.leads || []);
      if (res.data.leads?.length > 0) {
        setSelectedLeadId(res.data.leads[0].id);
      }
    } catch (err) {
      console.error('Failed to load leads:', err);
    }
  };

  const fetchAvailableSlots = async (date) => {
    try {
      const res = await api.get(`/appointments/available-slots?date=${date}`);
      setAvailableSlots(res.data.slots || []);
    } catch (err) {
      console.error('Failed to fetch available slots:', err);
    }
  };

  const handleBook = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedSlot || !selectedLeadId) {
      setErrorMsg('Please select a lead and an available time slot.');
      return;
    }

    try {
      await api.post('/appointments', {
        lead_id: selectedLeadId,
        scheduled_time: selectedSlot,
        duration_minutes: 30,
        notes
      });

      setSuccessMsg('Product demo appointment confirmed and scheduled successfully.');
      setShowBookModal(false);
      setSelectedSlot('');
      setNotes('');
      fetchAppointments();
      fetchAvailableSlots(selectedDate);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to book appointment.');
    }
  };

  const handleCancel = async (id) => {
    if (!window.confirm('Are you sure you want to cancel this appointment? The calendar slot will be reopened.')) {
      return;
    }

    try {
      await api.patch(`/appointments/${id}/cancel`);
      fetchAppointments();
      fetchAvailableSlots(selectedDate);
    } catch (err) {
      console.error('Failed to cancel appointment:', err);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleAppt || !selectedSlot) return;

    try {
      await api.patch(`/appointments/${rescheduleAppt.id}/reschedule`, {
        scheduled_time: selectedSlot,
        notes
      });

      setRescheduleAppt(null);
      setSelectedSlot('');
      fetchAppointments();
      fetchAvailableSlots(selectedDate);
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to reschedule appointment.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Calendar & Demo Appointments</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time appointment schedule with ACID double-booking prevention.
          </p>
        </div>
        <button
          onClick={() => { setShowBookModal(true); setErrorMsg(''); }}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center space-x-2 transition-all shadow-sm shadow-blue-500/20 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Schedule Demo Slot</span>
        </button>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg('')} className="font-bold">&times;</button>
        </div>
      )}

      {/* Grid: Appointments List & Available Slots Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Confirmed Appointments Table */}
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Scheduled Demonstrations</h2>
              <p className="text-[11px] text-slate-400">Confirmed customer demo meetings</p>
            </div>
            <span className="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
              {appointments.length} total
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px] bg-white">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Customer Lead</th>
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan="5" className="py-10 text-center text-slate-400">Loading appointments...</td>
                  </tr>
                ) : appointments.length === 0 ? (
                  <tr>
                    <td colSpan="5" className="py-12 text-center text-slate-400">
                      No appointments scheduled yet.
                    </td>
                  </tr>
                ) : (
                  appointments.map((appt) => (
                    <tr key={appt.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {new Date(appt.scheduled_time).toLocaleString([], {
                          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        <div className="font-semibold text-slate-900">{appt.lead_name}</div>
                        <div className="text-[11px] text-slate-400">{appt.lead_email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600 font-medium">{appt.lead_company || '—'}</td>
                      <td className="py-3.5 px-4">
                        <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                          appt.status === 'confirmed' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                          appt.status === 'rescheduled' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                          'bg-slate-100 text-slate-500 line-through'
                        }`}>
                          {appt.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2">
                        {appt.status === 'confirmed' && (
                          <>
                            <button
                              onClick={() => { setRescheduleAppt(appt); setSelectedSlot(''); }}
                              className="text-slate-600 hover:text-slate-900 p-1 rounded hover:bg-slate-100 transition-colors"
                              title="Reschedule Slot"
                            >
                              <RotateCw className="w-3.5 h-3.5 inline" />
                            </button>
                            <button
                              onClick={() => handleCancel(appt.id)}
                              className="text-rose-600 hover:text-rose-800 p-1 rounded hover:bg-rose-50 transition-colors"
                              title="Cancel Appointment"
                            >
                              <XCircle className="w-3.5 h-3.5 inline" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Real-Time Availability Inspector */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Live Calendar Slots</h2>
              <p className="text-[11px] text-slate-400">Verified backend availability</p>
            </div>
            <Clock className="w-4 h-4 text-slate-500" />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1.5">Select Inspection Date:</label>
            <input
              type="date"
              value={selectedDate}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900 transition-colors"
            />
          </div>

          <div>
            <span className="text-[11px] font-bold text-slate-700 block mb-2">
              Available 30-min Slots ({availableSlots.length} open):
            </span>
            {availableSlots.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No available slots on this date.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {availableSlots.map((slot) => {
                  const timeStr = slot.split('T')[1].slice(0, 5) + ' UTC';
                  return (
                    <button
                      key={slot}
                      onClick={() => { setSelectedSlot(slot); setShowBookModal(true); }}
                      className="p-2 text-center text-xs font-semibold bg-slate-50 hover:bg-slate-900 hover:text-white border border-slate-200 rounded-lg transition-colors"
                    >
                      {timeStr}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center space-x-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>Guaranteed zero double-booking via SQLite partial unique index</span>
          </div>
        </div>
      </div>

      {/* Book Appointment Modal */}
      {showBookModal && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Schedule Product Demo</h2>
              <button onClick={() => setShowBookModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleBook} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Select Customer Lead *</label>
                <select
                  required
                  value={selectedLeadId}
                  onChange={(e) => setSelectedLeadId(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                >
                  {leads.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.company || l.email || 'No company'})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Target Time Slot (ISO UTC) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2026-11-28T14:00:00.000Z"
                  value={selectedSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2.5 font-mono text-[11px] focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Meeting Notes / Agenda</label>
                <textarea
                  rows="2"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Product demo focusing on voice automation..."
                  className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowBookModal(false)}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold"
                >
                  Confirm Booking
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleAppt && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Reschedule Appointment</h2>
              <button onClick={() => setRescheduleAppt(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReschedule} className="mt-4 space-y-3.5 text-xs">
              <p className="text-slate-600 leading-relaxed">
                Rescheduling demo for <strong>{rescheduleAppt.lead_name}</strong>.
              </p>

              <div>
                <label className="block font-bold text-slate-700 mb-1">New Slot Time (ISO UTC) *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 2026-11-29T15:00:00.000Z"
                  value={selectedSlot}
                  onChange={(e) => setSelectedSlot(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2.5 font-mono text-[11px] focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setRescheduleAppt(null)}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold"
                >
                  Update Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
