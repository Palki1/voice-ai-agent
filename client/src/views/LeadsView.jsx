import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { Plus, Search, Trash2, Eye, X, Award, AlertCircle, PhoneCall, ChevronRight } from 'lucide-react';

export default function LeadsView() {
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedLead, setSelectedLead] = useState(null);
  const [leadDetail, setLeadDetail] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // New Lead Form State
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    budget: '',
    decision_authority: '',
    purchase_urgency: '',
    requirements: '',
    qualification_status: 'New'
  });

  useEffect(() => {
    fetchLeads();
  }, [statusFilter]);

  const fetchLeads = async () => {
    try {
      setLoading(true);
      const params = {};
      if (statusFilter !== 'All') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get('/leads', { params });
      setLeads(res.data.leads || []);
    } catch (err) {
      console.error('Failed to load leads:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    fetchLeads();
  };

  const handleCreateLead = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const payload = {
        ...formData,
        budget: formData.budget ? parseFloat(formData.budget) : 0
      };
      await api.post('/leads', payload);
      setShowAddModal(false);
      setFormData({
        name: '', email: '', phone: '', company: '', budget: '',
        decision_authority: '', purchase_urgency: '', requirements: '', qualification_status: 'New'
      });
      fetchLeads();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to save lead record.');
    }
  };

  const handleDeleteLead = async (id) => {
    try {
      await api.delete(`/leads/${id}`);
      setDeleteConfirmId(null);
      if (selectedLead?.id === id) setSelectedLead(null);
      fetchLeads();
    } catch (err) {
      console.error('Failed to delete lead:', err);
    }
  };

  const handleViewDetail = async (lead) => {
    try {
      setSelectedLead(lead);
      const res = await api.get(`/leads/${lead.id}`);
      setLeadDetail(res.data);
    } catch (err) {
      console.error('Failed to load lead details:', err);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">CRM Lead Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verified prospect directory with deterministic BANT qualification scores.
          </p>
        </div>
        <button
          onClick={() => setShowAddModal(true)}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center space-x-2 transition-all shadow-sm shadow-blue-500/20 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Lead</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3.5 shadow-sm">
        <form onSubmit={handleSearch} className="flex items-center space-x-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name, email, or company..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-100 transition-colors"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors"
          >
            Search
          </button>
        </form>

        <div className="flex items-center space-x-1.5 text-xs">
          <span className="text-slate-400 font-medium mr-1">Status:</span>
          {['All', 'Qualified', 'Follow-up', 'Contacted', 'New'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${statusFilter === status
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Leads Table */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Customer Name</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Company</th>
                <th className="py-3 px-4">Budget</th>
                <th className="py-3 px-4">BANT Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="py-10 text-center text-slate-400">
                    Loading records from database...
                  </td>
                </tr>
              ) : leads.length === 0 ? (
                <tr>
                  <td colSpan="7" className="py-12 text-center text-slate-400">
                    No leads found matching current criteria.
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900">{lead.name}</td>
                    <td className="py-3.5 px-4 text-slate-600">
                      <div>{lead.email || '—'}</div>
                      <div className="text-[11px] text-slate-400">{lead.phone || ''}</div>
                    </td>
                    <td className="py-3.5 px-4 text-slate-600 font-medium">{lead.company || '—'}</td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-slate-800">
                      {lead.budget ? `$${lead.budget.toLocaleString()}` : '$0'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-[11px]">
                          {lead.lead_score}
                        </span>
                        <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                          <div
                            className={`h-full ${lead.lead_score >= 60 ? 'bg-emerald-500' : lead.lead_score >= 30 ? 'bg-amber-500' : 'bg-slate-400'}`}
                            style={{ width: `${Math.min(100, lead.lead_score)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${lead.qualification_status === 'Qualified' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                          lead.qualification_status === 'Follow-up' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                            lead.qualification_status === 'Contacted' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                              'bg-slate-100 text-slate-600'
                        }`}>
                        {lead.qualification_status}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <button
                        onClick={() => handleViewDetail(lead)}
                        className="text-slate-600 hover:text-slate-900 p-1 rounded hover:bg-slate-100 transition-colors"
                        title="View details & conversation history"
                      >
                        <Eye className="w-3.5 h-3.5 inline" />
                      </button>
                      <button
                        onClick={() => setDeleteConfirmId(lead.id)}
                        className="text-rose-600 hover:text-rose-800 p-1 rounded hover:bg-rose-50 transition-colors"
                        title="Delete lead record"
                      >
                        <Trash2 className="w-3.5 h-3.5 inline" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white rounded-xl border border-slate-200 max-w-sm w-full p-6 shadow-xl">
            <h2 className="text-sm font-bold text-slate-900">Confirm Record Deletion</h2>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">
              Are you sure you want to delete this lead? All associated demo appointments and conversation transcripts will be permanently removed.
            </p>
            <div className="mt-5 flex justify-end space-x-2">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteLead(deleteConfirmId)}
                className="px-3.5 py-2 text-xs bg-rose-600 hover:bg-rose-700 text-white rounded-lg font-semibold transition-colors"
              >
                Delete Record
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lead Detail Drawer / Modal */}
      {selectedLead && leadDetail && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-end z-50 backdrop-blur-sm">
          <div className="bg-white w-full max-w-lg h-full p-6 shadow-2xl overflow-y-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-bold text-slate-900">{selectedLead.name}</h2>
                <p className="text-xs text-slate-500">{selectedLead.company || 'Individual Client'}</p>
              </div>
              <button onClick={() => setSelectedLead(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* BANT Qualification Breakdown */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">BANT Lead Score</span>
                <span className="text-xs font-bold bg-white border border-slate-200 px-2.5 py-0.5 rounded text-slate-900">
                  {selectedLead.lead_score} / 100
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-400 text-[11px] block font-semibold">Budget:</span>
                  <span className="font-semibold text-slate-900">${selectedLead.budget || 0}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block font-semibold">Authority:</span>
                  <span className="font-semibold text-slate-900">{selectedLead.decision_authority || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block font-semibold">Timeline:</span>
                  <span className="font-semibold text-slate-900">{selectedLead.purchase_urgency || 'Not specified'}</span>
                </div>
                <div>
                  <span className="text-slate-400 text-[11px] block font-semibold">Status:</span>
                  <span className="font-semibold text-slate-900">{selectedLead.qualification_status}</span>
                </div>
              </div>
              {selectedLead.requirements && (
                <div className="pt-2.5 border-t border-slate-200 text-xs">
                  <span className="text-slate-400 text-[11px] block font-semibold">Stated Requirements:</span>
                  <p className="text-slate-700 mt-1 leading-relaxed">{selectedLead.requirements}</p>
                </div>
              )}
            </div>

            {/* Associated Appointments */}
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2">Confirmed Demos</h3>
              {leadDetail.appointments?.length === 0 ? (
                <p className="text-xs text-slate-400">No scheduled appointments for this lead.</p>
              ) : (
                <div className="space-y-2">
                  {leadDetail.appointments.map(a => (
                    <div key={a.id} className="p-3 border border-slate-200 rounded-lg text-xs flex justify-between items-center bg-slate-50/50">
                      <div>
                        <p className="font-bold text-slate-900">{new Date(a.scheduled_time).toLocaleString()}</p>
                        <p className="text-[11px] text-slate-500">{a.notes || 'No notes'}</p>
                      </div>
                      <span className="capitalize text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Add New CRM Lead</h2>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateLead} className="mt-4 space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Customer Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Wick"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Work Email</label>
                  <input
                    type="email"
                    placeholder="john@company.com"
                    value={formData.email}
                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Company</label>
                  <input
                    type="text"
                    placeholder="Continental Inc"
                    value={formData.company}
                    onChange={e => setFormData({ ...formData, company: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Monthly Budget ($)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 799"
                    value={formData.budget}
                    onChange={e => setFormData({ ...formData, budget: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Authority Level</label>
                  <input
                    type="text"
                    placeholder="e.g. Decision Maker"
                    value={formData.decision_authority}
                    onChange={e => setFormData({ ...formData, decision_authority: e.target.value })}
                    className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Requirements / Notes</label>
                <textarea
                  rows="2"
                  value={formData.requirements}
                  onChange={e => setFormData({ ...formData, requirements: e.target.value })}
                  placeholder="Inbound sales qualification volume and requirements..."
                  className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold transition-colors"
                >
                  Save Lead Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
