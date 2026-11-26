import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import AuthView from './views/AuthView.jsx';
import DashboardView from './views/DashboardView.jsx';
import VoiceAgentView from './views/VoiceAgentView.jsx';
import LeadsView from './views/LeadsView.jsx';
import AppointmentsView from './views/AppointmentsView.jsx';
import KnowledgeBaseView from './views/KnowledgeBaseView.jsx';
import LegalModal from './views/LegalModal.jsx';
import {
  LayoutDashboard, Mic, Users, Calendar, BookOpen, LogOut, ShieldCheck,
  Sparkles, Radio, CheckCircle2
} from 'lucide-react';

function MainApp() {
  const { user, loading, logout } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [legalType, setLegalType] = useState(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex flex-col items-center justify-center text-xs text-slate-300 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-blue-500 to-indigo-600 text-white font-black text-base flex items-center justify-center shadow-lg shadow-indigo-500/30 animate-pulse">
          SP
        </div>
        <span className="font-medium tracking-wide">Authenticating SalesPilot AI enterprise session...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Executive Pipeline', icon: LayoutDashboard },
    { id: 'voice', label: 'AI Voice Console', icon: Mic },
    { id: 'leads', label: 'CRM Leads Directory', icon: Users },
    { id: 'appointments', label: 'Calendar Demos', icon: Calendar },
    { id: 'knowledge', label: 'RAG Knowledge Base', icon: BookOpen }
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col antialiased text-slate-900">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200/90 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center space-x-3.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center tracking-tight shadow-sm shadow-blue-500/20">
              SP
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-base font-extrabold text-slate-900 tracking-tight">SalesPilot AI</span>
                <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full tracking-wider uppercase">
                  Enterprise
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Autonomous Sales Voice Agent</p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            <div className="hidden sm:flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>API Gateway Active</span>
            </div>

            <div className="flex items-center space-x-3 pl-3 border-l border-slate-200">
              <div className="text-right hidden sm:block">
                <p className="text-xs font-bold text-slate-900 tracking-tight">{user.name}</p>
                <p className="text-[10px] text-slate-500 capitalize">{user.role || 'Sales Representative'}</p>
              </div>
              <button
                onClick={logout}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                title="Sign Out of Session"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 flex flex-col md:flex-row gap-6">
        {/* Navigation Sidebar */}
        <aside className="w-full md:w-60 shrink-0 space-y-4">
          <nav className="bg-white border border-slate-200/90 rounded-2xl p-2.5 shadow-xs space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentTab(item.id)}
                  className={`w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all ${isActive
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="p-4 bg-white border border-slate-200/90 rounded-2xl shadow-xs text-center space-y-1.5">
            <ShieldCheck className="w-5 h-5 text-emerald-600 mx-auto" />
            <p className="text-xs font-bold text-slate-900">ACID Concurrency Safe</p>
            <p className="text-[11px] text-slate-500 leading-tight">
              Calendar bookings are protected against double-booking race conditions.
            </p>
          </div>
        </aside>

        {/* Dynamic Viewport */}
        <main className="flex-1 min-w-0">
          {currentTab === 'dashboard' && <DashboardView onNavigate={(tab) => setCurrentTab(tab)} />}
          {currentTab === 'voice' && <VoiceAgentView onLeadCreated={() => { }} />}
          {currentTab === 'leads' && <LeadsView />}
          {currentTab === 'appointments' && <AppointmentsView />}
          {currentTab === 'knowledge' && <KnowledgeBaseView />}
        </main>
      </div>

      {/* Enterprise Footer */}
      <footer className="border-t border-slate-200/80 bg-white py-4 px-6 text-center text-xs text-slate-400 shadow-xs mt-auto">
        <div className="flex flex-col sm:flex-row items-center justify-between max-w-7xl mx-auto gap-2">
          <span>&copy; {new Date().getFullYear()} SalesPilot AI. Fortivex AI Assessment Architecture.</span>
          <div className="flex items-center space-x-4 text-slate-600 font-semibold">
            <button onClick={() => setLegalType('privacy')} className="hover:text-blue-600 hover:underline">Privacy Policy</button>
            <button onClick={() => setLegalType('terms')} className="hover:text-blue-600 hover:underline">Terms and Conditions</button>
          </div>
        </div>
      </footer>

      {/* Legal Compliance Modal */}
      <LegalModal
        isOpen={!!legalType}
        type={legalType}
        onClose={() => setLegalType(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
