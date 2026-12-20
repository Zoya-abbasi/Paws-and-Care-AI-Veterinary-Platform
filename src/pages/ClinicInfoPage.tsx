import { useEffect, useState } from 'react';
import { CheckCircle2, FileText, Loader2, Save, Upload } from 'lucide-react';
import type { ClinicKnowledgeSection, ClinicKnowledgeState } from '../../shared/types';
import { api } from '../lib/api';

interface ClinicInfoPageProps {
  knowledge: ClinicKnowledgeState | null;
  onUpdated: (state: ClinicKnowledgeState) => void;
}

export function ClinicInfoPage({ knowledge, onUpdated }: ClinicInfoPageProps) {
  const [rawDoc, setRawDoc] = useState(knowledge?.rawDocument ?? '');
  const [docName, setDocName] = useState(knowledge?.documentName ?? '');
  const [savingDoc, setSavingDoc] = useState(false);
  const [sectionDrafts, setSectionDrafts] = useState<Record<string, string>>({});
  const [savingSection, setSavingSection] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<'document' | 'sections'>('document');

  useEffect(() => {
    if (knowledge) {
      setRawDoc(knowledge.rawDocument);
      setDocName(knowledge.documentName ?? '');
      const drafts: Record<string, string> = {};
      for (const s of knowledge.sections) drafts[s.key] = s.content;
      setSectionDrafts(drafts);
    }
  }, [knowledge]);

  const showSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDocName(file.name);
    setRawDoc(text);
  };

  const handleSaveDoc = async () => {
    setSavingDoc(true);
    try {
      const updated = await api.saveClinicDocument(docName.trim() || null, rawDoc);
      onUpdated(updated);
      showSaved('Authoritative clinic document saved and synced to the AI Assistant.');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleSaveSection = async (key: ClinicKnowledgeSection['key']) => {
    setSavingSection(key);
    try {
      const updated = await api.saveClinicSection(key, sectionDrafts[key] ?? '');
      onUpdated(updated);
      showSaved('Section updated and available to the AI Assistant.');
    } finally {
      setSavingSection(null);
    }
  };

  const sections = knowledge?.sections ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sage-600 mb-1">Authoritative Knowledge Source</p>
          <h1 className="font-display text-3xl font-medium text-forest-900">Clinic Information</h1>
          <p className="text-sm text-charcoal-500 mt-1.5 max-w-2xl leading-relaxed">
            Provide your complete Paws &amp; Care business information document here. The AI Assistant quotes only facts, prices, hours, and veterinary team members you supply.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-ivory-200 border border-ivory-300 shrink-0">
          <button
            type="button"
            onClick={() => setMode('document')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'document' ? 'bg-white text-forest-900 shadow-xs' : 'text-charcoal-500 hover:text-forest-900'
            }`}
          >
            Full Document
          </button>
          <button
            type="button"
            onClick={() => setMode('sections')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'sections' ? 'bg-white text-forest-900 shadow-xs' : 'text-charcoal-500 hover:text-forest-900'
            }`}
          >
            Structured Sections
          </button>
        </div>
      </div>

      {savedNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {mode === 'document' ? (
        <div className="rounded-2xl bg-white border border-ivory-300 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-sage-600" />
              <div>
                <h2 className="font-display text-xl font-medium text-forest-900">
                  Paws &amp; Care Master Document
                </h2>
                <p className="text-xs text-charcoal-500">
                  Paste your clinic document or upload a .txt / .md file
                </p>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-ivory-300 bg-ivory-50 hover:bg-ivory-200 text-xs font-medium text-forest-900 cursor-pointer transition-colors whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Upload .txt / .md
              <input type="file" accept=".txt,.md,.csv,.json" onChange={handleUploadFile} className="sr-only" />
            </label>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              placeholder="Document title (optional, e.g. Paws & Care Clinic Guide)"
              className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-4 py-2.5 text-sm text-charcoal-900 focus:bg-white focus:border-forest-700"
            />
            <textarea
              value={rawDoc}
              onChange={(e) => setRawDoc(e.target.value)}
              rows={15}
              placeholder="Paste your complete Paws & Care business information document here — consultations, vaccination schedules & prices, diagnostics, surgery & dental, grooming packages, boarding & daycare, pet food, accessories, veterinary team, operating hours, emergency protocols, and contact details…"
              className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-4 py-3 text-sm text-charcoal-900 leading-relaxed focus:bg-white focus:border-forest-700 font-sans"
            />
          </div>

          <div className="flex items-center justify-between gap-4 pt-2 border-t border-ivory-200">
            <span className="text-xs text-charcoal-500 tabular-nums">
              {rawDoc.trim().length.toLocaleString()} characters
              {knowledge?.updatedAt ? ` · Last updated ${new Date(knowledge.updatedAt).toLocaleString()}` : ''}
            </span>
            <button
              type="button"
              onClick={handleSaveDoc}
              disabled={savingDoc}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 disabled:opacity-60 text-ivory-50 text-sm font-medium transition-colors"
            >
              {savingDoc ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Document
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sections.map((sec) => (
            <div key={sec.id} className="rounded-2xl bg-white border border-ivory-300 p-5 space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-medium text-forest-900">{sec.title}</h3>
                {sec.updatedAt && (
                  <span className="text-[11px] text-emerald-700">Saved</span>
                )}
              </div>
              <textarea
                rows={4}
                value={sectionDrafts[sec.key] ?? ''}
                onChange={(e) =>
                  setSectionDrafts((prev) => ({ ...prev, [sec.key]: e.target.value }))
                }
                placeholder={`Enter exact Paws & Care details for ${sec.title.toLowerCase()}…`}
                className="w-full rounded-xl border border-ivory-300 bg-ivory-50 px-3.5 py-2.5 text-sm text-charcoal-900 focus:bg-white focus:border-forest-700 leading-relaxed"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingSection === sec.key}
                  onClick={() => handleSaveSection(sec.key)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-forest-900 hover:bg-forest-800 disabled:opacity-60 text-ivory-50 text-xs font-medium transition-colors"
                >
                  {savingSection === sec.key ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
