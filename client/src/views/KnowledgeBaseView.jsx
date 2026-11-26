import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { BookOpen, Search, Plus, Trash2, X, CheckCircle2, Layers, Sparkles } from 'lucide-react';

export default function KnowledgeBaseView() {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Form State
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('features');

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const res = await api.get('/rag/documents');
      setDocuments(res.data.documents || []);
    } catch (err) {
      console.error('Failed to load RAG documents:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddDocument = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api.post('/rag/documents', { title, content, category });
      setSuccessMsg('Knowledge document ingested, chunked, and embedded into SQLite vector store.');
      setShowAddModal(false);
      setTitle('');
      setContent('');
      fetchDocuments();
    } catch (err) {
      setErrorMsg(err.response?.data?.error || 'Failed to ingest document.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this knowledge document and all its indexed vector chunks?')) return;
    try {
      await api.delete(`/rag/documents/${id}`);
      fetchDocuments();
    } catch (err) {
      console.error('Failed to delete document:', err);
    }
  };

  const handleSemanticSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearching(true);
    try {
      const res = await api.post('/rag/search', { query: searchQuery.trim(), topK: 3 });
      setSearchResults(res.data.results || []);
    } catch (err) {
      console.error('Semantic search failed:', err);
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">RAG Knowledge Base & Vector Index</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Indexed product documentation, pricing tables, and compliance policies used by Alex for grounded answers.
          </p>
        </div>
        <button
          onClick={() => { setShowAddModal(true); setErrorMsg(''); }}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center space-x-2 transition-all shadow-sm shadow-blue-500/20 self-start"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Ingest Document</span>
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

      {/* Live Semantic Search Vector Testing Sandbox */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-sm space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Semantic Retrieval Sandbox</h2>
            <p className="text-[11px] text-slate-400">Test cosine similarity vector matching in real time</p>
          </div>
          <span className="text-[11px] text-slate-500 font-mono bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
            Cosine Similarity &ge; 0.10
          </span>
        </div>

        <form onSubmit={handleSemanticSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="e.g. How much does Starter tier cost? or What is your refund policy?"
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-100 transition-colors"
            />
          </div>
          <button
            type="submit"
            disabled={searching || !searchQuery.trim()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm disabled:opacity-40"
          >
            {searching ? 'Computing...' : 'Run Vector Search'}
          </button>
        </form>

        {/* Results */}
        {searchResults && (
          <div className="mt-3 pt-3 border-t border-slate-100 space-y-2.5">
            <div className="text-[11px] font-bold text-slate-800">
              Retrieved {searchResults.length} Semantic Chunks:
            </div>
            {searchResults.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No semantic matches found above similarity threshold.</p>
            ) : (
              searchResults.map((res, idx) => (
                <div key={idx} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-medium">
                    <span className="text-slate-900 font-bold">{res.title}</span>
                    <span className="font-mono text-[11px] bg-slate-200 text-slate-800 font-bold px-2 py-0.5 rounded">
                      Similarity: {(res.similarity * 100).toFixed(1)}%
                    </span>
                  </div>
                  <p className="text-slate-700 font-mono text-[11px] leading-relaxed bg-white p-2.5 rounded border border-slate-200/60">
                    {res.chunkText}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Documents Directory */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Indexed Knowledge Documents</h2>
            <p className="text-[11px] text-slate-400">Knowledge sources embedded into dense vectors</p>
          </div>
          <span className="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
            {documents.length} sources
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {loading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading documents...</div>
          ) : documents.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No documents ingested.</div>
          ) : (
            documents.map((doc) => (
              <div key={doc.id} className="p-4 flex items-center justify-between hover:bg-slate-50/70 transition-colors">
                <div className="space-y-1">
                  <div className="flex items-center space-x-2">
                    <BookOpen className="w-4 h-4 text-slate-500" />
                    <span className="text-xs font-bold text-slate-900">{doc.title}</span>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      {doc.category}
                    </span>
                  </div>
                  <div className="flex items-center space-x-3 text-[11px] text-slate-400">
                    <span className="flex items-center space-x-1">
                      <Layers className="w-3 h-3" />
                      <span>{doc.chunk_count} vector chunks</span>
                    </span>
                    <span>&bull;</span>
                    <span>Indexed on {new Date(doc.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <button
                  onClick={() => handleDelete(doc.id)}
                  className="text-slate-400 hover:text-rose-600 p-1.5 rounded hover:bg-rose-50 transition-colors"
                  title="Delete document and vector embeddings"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Ingest Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-200">
              <h2 className="text-sm font-bold text-slate-900">Ingest Knowledge Document</h2>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mt-3 p-2.5 bg-rose-50 border border-rose-200 rounded text-xs text-rose-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleAddDocument} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Document Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Enterprise SLA & Support Policy"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Category *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2.5 focus:outline-none focus:border-slate-900"
                >
                  <option value="pricing">Pricing & Subscriptions</option>
                  <option value="features">Product Features & Capabilities</option>
                  <option value="policy">Security & Company Policies</option>
                  <option value="faq">Frequently Asked Questions (FAQ)</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Knowledge Content (Text / Markdown) *</label>
                <textarea
                  required
                  rows="6"
                  placeholder="Enter detailed company policies, product capabilities, pricing rules..."
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full border border-slate-200 rounded-lg p-2.5 font-mono text-[11px] focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="pt-2 flex justify-end space-x-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-bold"
                >
                  Ingest & Index Vectors
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
