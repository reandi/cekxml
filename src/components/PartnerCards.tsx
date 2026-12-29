import { ExternalLink } from 'lucide-react';
import { getActivePartners } from '../config/monetization';

export function PartnerCards() {
  const partners = getActivePartners();
  if (partners.length === 0) return null;

  return (
    <section
      aria-label="Rekomendasi partner"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Rekomendasi Alat &amp; Pendampingan
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {partners.map((partner) => (
          <a
            key={partner.id}
            href={partner.url}
            target="_blank"
            rel="noopener noreferrer sponsored"
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-navy-700 hover:bg-navy-50/50"
          >
            <div>
              <span className="inline-block rounded-full bg-navy-100 px-2 py-0.5 text-[11px] font-semibold text-navy-800">
                {partner.badge}
              </span>
              <h4 className="mt-2 text-sm font-bold text-navy-900 group-hover:underline">
                {partner.title}
              </h4>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {partner.description}
              </p>
            </div>
            <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              {partner.ctaLabel}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </a>
        ))}
      </div>
    </section>
  );
}
