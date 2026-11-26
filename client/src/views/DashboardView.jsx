import React, { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { 
  Users, UserCheck, Clock, Calendar, TrendingUp, Award, ArrowUpRight, 
  Inbox, Sparkles, Filter, ChevronRight, CheckCircle2, ShieldCheck
} from 'lucide-react';

export default function DashboardView({ onNavigate }) {
  const [metrics, setMetrics] = useState(null);
  const [recentLeads, setRecentLeads] = useState([]);
  const [recentAppointments, setRecentAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [statsRes, leadsRes, apptsRes] = await Promise.all([
        api.get('/leads/stats/overview'),
        api.get('/leads?limit=5'),
        api.get('/appointments?status=confirmed')
      ]);

      setMetrics(statsRes.data.metrics);
      setRecentLeads(leadsRes.data.leads || []);
      setRecentAppointments(apptsRes.data.appointments || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-xs text-slate-500 flex items-center justify-center space-x-2">
        <Sparkles className="w-4 h-4 animate-spin text-slate-700" />
        <span>Loading enterprise CRM pipeline metrics...</span>
      </div>
    );
  }

  const m = metrics || {
    totalLeads: 0,
    qualifiedLeads: 0,
    pendingFollowups: 0,
    confirmedAppointments: 0,
    conversionRate: 0,
    averageLeadScore: 0
  };

  return (
    <div className="space-y-6">
      {/* Executive Hero Banner */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2.5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">CRM Executive Pipeline</h1>
            <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Live DB
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-xl leading-relaxed">
            Real-time sales velocity, deterministic BANT qualification metrics, and confirmed product demonstration appointments.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => onNavigate('voice')}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center space-x-2 transition-all shadow-sm shadow-blue-500/20"
          >
            <span>Launch AI Voice Agent</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Verified Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-blue-200 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Total Leads</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 tracking-tight">{m.totalLeads}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Database verified</p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-emerald-200 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Qualified</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <UserCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-2 tracking-tight">{m.qualifiedLeads}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">BANT score &ge; 60</p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-amber-200 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Follow-ups</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-600 mt-2 tracking-tight">{m.pendingFollowups}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Score 30 to 59</p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-blue-200 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Booked Demos</span>
            <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-600 flex items-center justify-center">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-violet-600 mt-2 tracking-tight">{m.confirmedAppointments}</div>
          <p className="text-[11px] text-slate-400 mt-0.5">ACID confirmed</p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-cyan-200 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Conversion Rate</span>
            <div className="w-7 h-7 rounded-lg bg-cyan-50 text-cyan-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 tracking-tight">{m.conversionRate}%</div>
          <p className="text-[11px] text-slate-400 mt-0.5">Converted / total</p>
        </div>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm hover:shadow-md hover:border-indigo-200 transition-all">
          <div className="flex items-center justify-between text-slate-600 text-xs font-semibold">
            <span>Avg BANT Score</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 tracking-tight">{m.averageLeadScore}<span className="text-xs font-normal text-slate-400">/100</span></div>
          <p className="text-[11px] text-slate-400 mt-0.5">Weighted rubric</p>
        </div>
      </div>

      {/* Two Column Layout: Recent Leads and Upcoming Appointments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Inbound Leads */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Inbound Customer Leads</h2>
              <p className="text-[11px] text-slate-400">Captured via voice & text conversations</p>
            </div>
            <button
              onClick={() => onNavigate('leads')}
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center space-x-1"
            >
              <span>View all</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4">
            {recentLeads.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Inbox className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-medium text-slate-600">No leads captured in the database yet.</p>
                <p className="text-[11px] text-slate-400 mt-1">Start speaking or chatting with Alex to automatically qualify leads.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentLeads.map((lead) => (
                  <div key={lead.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{lead.name}</p>
                      <p className="text-[11px] text-slate-500">
                        {lead.company ? `${lead.company} &bull; ` : ''}
                        {lead.email || 'No email provided'}
                      </p>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                        Score: {lead.lead_score}
                      </span>
                      <span className={`text-[11px] px-2 py-0.5 rounded font-semibold ${
                        lead.qualification_status === 'Qualified' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        lead.qualification_status === 'Follow-up' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        'bg-slate-100 text-slate-600'
                      }`}>
                        {lead.qualification_status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Confirmed Demo Appointments */}
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/60">
            <div>
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Scheduled Demonstrations</h2>
              <p className="text-[11px] text-slate-400">ACID double-booking protected calendar</p>
            </div>
            <button
              onClick={() => onNavigate('appointments')}
              className="text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center space-x-1"
            >
              <span>View calendar</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-4">
            {recentAppointments.length === 0 ? (
              <div className="text-center py-12 text-slate-400">
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-xs font-medium text-slate-600">No scheduled appointments on the calendar.</p>
                <p className="text-[11px] text-slate-400 mt-1">Ask the Voice Agent to book a demo slot or schedule manually.</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentAppointments.slice(0, 5).map((appt) => (
                  <div key={appt.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-900">{appt.lead_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(appt.scheduled_time).toLocaleString([], {
                          month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                        })} ({appt.duration_minutes} mins)
                      </p>
                    </div>
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      Confirmed
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
