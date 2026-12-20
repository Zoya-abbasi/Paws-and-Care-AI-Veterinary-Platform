import { FileText, ArrowRight } from 'lucide-react';
import type { ClinicKnowledgeState, NavPage } from '../../shared/types';
import { ASSETS } from '../lib/assets';
import { SafeImage } from '../components/SafeImage';

interface ServicesPageProps {
  knowledge: ClinicKnowledgeState | null;
  onNavigate: (page: NavPage) => void;
}

const SPOTLIGHTS = [
  {
    key: 'consultations',
    title: 'Veterinary Consultations',
    caption: 'Preventive wellness exams, follow-ups, and attentive clinical assessments.',
    image: ASSETS.vetCare,
  },
  {
    key: 'grooming',
    title: 'Grooming Spa',
    caption: 'Calm botanical bathing, breed-appropriate styling, and coat hygiene.',
    image: ASSETS.groomingSpa,
  },
  {
    key: 'boarding',
    title: 'Boarding & Daycare',
    caption: 'Thoughtfully designed rest alcoves and supervised daytime care.',
    image: ASSETS.boardingLounge,
  },
] as const;

export function ServicesPage({ knowledge, onNavigate }: ServicesPageProps) {
  const sections = knowledge?.sections ?? [];
  const getSectionContent = (key: string) =>
    sections.find((s) => s.key === key)?.content.trim() || '';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sage-600 mb-1">Paws &amp; Care Catalogue</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium text-forest-900">
            Clinic Services
          </h1>
          <p className="text-sm text-charcoal-500 mt-1.5 max-w-2xl leading-relaxed">
            Service details and prices reflect your authoritative Paws &amp; Care business information document. No services, doctors, or prices are ever invented.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('clinic-info')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-forest-900 hover:bg-forest-800 text-ivory-50 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <FileText className="w-3.5 h-3.5 text-gold-400" />
          Manage Clinic Document
        </button>
      </div>

      {/* Editorial Photography Spotlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {SPOTLIGHTS.map((item) => {
          const content = getSectionContent(item.key);
          return (
            <article
              key={item.key}
              className="rounded-2xl bg-white border border-ivory-300 overflow-hidden flex flex-col"
            >
              <div className="aspect-[4/3] overflow-hidden bg-ivory-200">
                <SafeImage
                  src={item.image}
                  alt={item.title}
                  className="w-full h-full object-cover"
                  fallbackTitle={item.title}
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-medium text-forest-900">{item.title}</h2>
                  {content ? (
                    <p className="text-sm text-charcoal-700 mt-2.5 whitespace-pre-wrap leading-relaxed">
                      {content}
                    </p>
                  ) : (
                    <p className="text-sm text-charcoal-500 mt-2 leading-relaxed">
                      {item.caption} Add exact packages and pricing in Clinic Information.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('clinic-info')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-forest-900 hover:text-sage-600"
                >
                  {content ? 'Edit pricing & details' : 'Add pricing & details'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* All Structured Care Categories */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-medium text-forest-900">All Care Categories</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sections
            .filter((s) => s.key !== 'team' && s.key !== 'hours_contact')
            .map((sec) => (
              <div
                key={sec.id}
                className="rounded-2xl bg-white border border-ivory-300 p-6 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl font-medium text-forest-900">{sec.title}</h3>
                    <span
                      className={`text-xs ${sec.content.trim() ? 'text-emerald-700 font-medium' : 'text-charcoal-400'}`}
                    >
                      {sec.content.trim() ? 'Populated' : 'Awaiting document'}
                    </span>
                  </div>
                  {sec.content.trim() ? (
                    <p className="text-sm text-charcoal-700 mt-2.5 whitespace-pre-wrap leading-relaxed">
                      {sec.content}
                    </p>
                  ) : (
                    <p className="text-sm text-charcoal-500 mt-2 leading-relaxed">
                      No clinic-specific details or prices have been added for this category yet.
                    </p>
                  )}
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('clinic-info')}
                    className="text-xs font-medium text-sage-600 hover:text-forest-900"
                  >
                    Update in Clinic Information →
                  </button>
                </div>
              </div>
            ))}
        </div>
      </section>
    </div>
  );
}
