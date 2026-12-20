import crypto from 'node:crypto';
import type {
  ClinicKnowledgeSection,
  ClinicKnowledgeState,
  Conversation,
  PendingConfirmation,
  ToolExecutionLog,
} from '../shared/types.js';

const DEFAULT_SECTIONS: ClinicKnowledgeSection[] = [
  { id: 'sec-consultations', key: 'consultations', title: 'Veterinary Consultations', content: '', updatedAt: null },
  { id: 'sec-vaccinations', key: 'vaccinations', title: 'Vaccinations & Schedules', content: '', updatedAt: null },
  { id: 'sec-diagnostics', key: 'diagnostics', title: 'Diagnostics & Laboratory', content: '', updatedAt: null },
  { id: 'sec-surgery', key: 'surgery_dental', title: 'Surgery & Dental Services', content: '', updatedAt: null },
  { id: 'sec-grooming', key: 'grooming', title: 'Grooming Services', content: '', updatedAt: null },
  { id: 'sec-boarding', key: 'boarding', title: 'Boarding & Daycare', content: '', updatedAt: null },
  { id: 'sec-pet-food', key: 'pet_food', title: 'Pet Food & Nutrition', content: '', updatedAt: null },
  { id: 'sec-accessories', key: 'accessories', title: 'Pet Accessories & Retail', content: '', updatedAt: null },
  { id: 'sec-preventive', key: 'preventive', title: 'Preventive Care', content: '', updatedAt: null },
  { id: 'sec-emergency', key: 'emergency', title: 'Emergency Services', content: '', updatedAt: null },
  { id: 'sec-team', key: 'team', title: 'Veterinary Team', content: '', updatedAt: null },
  { id: 'sec-hours', key: 'hours_contact', title: 'Operating Hours & Contact', content: '', updatedAt: null },
];

export interface LiveMetricsCache {
  totalCustomers: number | null;
  totalAppointments: number | null;
  upcomingAppointments: number | null;
  emailsSent: number;
}

class AppStore {
  public logs: ToolExecutionLog[] = [];
  public conversations: Map<string, Conversation> = new Map();
  public pendingConfirmations: Map<string, PendingConfirmation> = new Map();
  public clinicKnowledge: ClinicKnowledgeState = {
    documentName: null,
    rawDocument: '',
    updatedAt: null,
    sections: DEFAULT_SECTIONS.map((s) => ({ ...s })),
  };
  public metrics: LiveMetricsCache = {
    totalCustomers: null,
    totalAppointments: null,
    upcomingAppointments: null,
    emailsSent: 0,
  };
  public assistantModel = 'gemini-helium';
  public requireConfirmForSensitive = true;

  addLog(entry: Omit<ToolExecutionLog, 'id' | 'timestamp'>): ToolExecutionLog {
    const log: ToolExecutionLog = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.logs.unshift(log);
    if (this.logs.length > 250) {
      this.logs = this.logs.slice(0, 250);
    }
    if (log.category === 'email' && log.status === 'success') {
      const lower = log.toolName.toLowerCase();
      if (lower.includes('send') || lower.includes('mail') || lower.includes('compose') || lower.includes('email')) {
        this.metrics.emailsSent += 1;
      }
    }
    return log;
  }

  getConversationsList(): Conversation[] {
    return Array.from(this.conversations.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );
  }

  ensureConversation(id?: string): Conversation {
    if (id && this.conversations.has(id)) {
      return this.conversations.get(id)!;
    }
    const now = new Date().toISOString();
    const conv: Conversation = {
      id: id || crypto.randomUUID(),
      title: 'New consultation',
      createdAt: now,
      updatedAt: now,
      messages: [],
    };
    this.conversations.set(conv.id, conv);
    return conv;
  }

  deleteConversation(id: string): boolean {
    return this.conversations.delete(id);
  }

  updateClinicDocument(documentName: string | null, rawDocument: string): ClinicKnowledgeState {
    const now = new Date().toISOString();
    this.clinicKnowledge.documentName = documentName;
    this.clinicKnowledge.rawDocument = rawDocument;
    this.clinicKnowledge.updatedAt = now;
    return this.clinicKnowledge;
  }

  updateClinicSection(key: ClinicKnowledgeSection['key'], content: string): ClinicKnowledgeState {
    const now = new Date().toISOString();
    const section = this.clinicKnowledge.sections.find((s) => s.key === key);
    if (section) {
      section.content = content;
      section.updatedAt = now;
      this.clinicKnowledge.updatedAt = now;
    }
    return this.clinicKnowledge;
  }

  getCombinedKnowledgeText(): string {
    const filledSections = this.clinicKnowledge.sections
      .filter((s) => s.content.trim().length > 0)
      .map((s) => `## ${s.title}\n${s.content.trim()}`)
      .join('\n\n');

    const parts: string[] = [];
    if (this.clinicKnowledge.rawDocument.trim()) {
      parts.push(
        `### Authoritative Document${this.clinicKnowledge.documentName ? ` (${this.clinicKnowledge.documentName})` : ''}\n${this.clinicKnowledge.rawDocument.trim()}`
      );
    }
    if (filledSections) {
      parts.push(`### Structured Clinic Sections\n${filledSections}`);
    }
    return parts.join('\n\n').trim();
  }
}

export const appStore = new AppStore();
