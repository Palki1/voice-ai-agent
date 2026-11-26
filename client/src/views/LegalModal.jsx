import React from 'react';
import { X, Shield } from 'lucide-react';

export default function LegalModal({ isOpen, type, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
      <div className="bg-white border border-slate-200 rounded-lg max-w-xl w-full p-6 shadow-xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center space-x-2">
            <Shield className="w-4 h-4 text-slate-700" />
            <h2 className="text-sm font-bold text-slate-900">
              {type === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions'}
            </h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 text-xs text-slate-600 space-y-3 leading-relaxed">
          {type === 'privacy' ? (
            <>
              <p><strong>Effective Date:</strong> January 2026</p>
              <p>SalesPilot AI is committed to protecting your privacy and business communications. This Privacy Policy describes how we handle information collected through our voice agent and CRM platform.</p>
              <h3 className="font-bold text-slate-800 pt-1">1. Information Collection</h3>
              <p>We process customer contact details, business requirements, and audio transcripts strictly to provide autonomous sales consultation and lead qualification on behalf of our enterprise clients.</p>
              <h3 className="font-bold text-slate-800 pt-1">2. Audio Stream and Transcript Handling</h3>
              <p>Voice audio is converted to text in real time. We do not sell audio streams or transcripts to third-party advertisers. Data is encrypted using AES-256 at rest and TLS 1.3 in transit.</p>
              <h3 className="font-bold text-slate-800 pt-1">3. Model Training Exclusion</h3>
              <p>Customer proprietary information and conversation logs are never used to train public foundation artificial intelligence models.</p>
            </>
          ) : (
            <>
              <p><strong>Effective Date:</strong> January 2026</p>
              <p>By accessing or using the SalesPilot AI platform, you agree to be bound by these Terms and Conditions.</p>
              <h3 className="font-bold text-slate-800 pt-1">1. Authorized Use</h3>
              <p>SalesPilot AI provides autonomous sales voice agent capabilities for lawful business inquiries. Misuse of the voice pipeline for harassment, spam, or unlawful recording is strictly prohibited.</p>
              <h3 className="font-bold text-slate-800 pt-1">2. Service Level Commitments</h3>
              <p>While SalesPilot AI strives for high availability, schedule availability checks and appointment confirmations are subject to client calendar synchronization.</p>
              <h3 className="font-bold text-slate-800 pt-1">3. Limitation of Liability</h3>
              <p>SalesPilot AI and its operators provide this platform on an enterprise basis as configured by the authorized tenant.</p>
            </>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
