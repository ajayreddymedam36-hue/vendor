import React from 'react';
import { Sparkles } from 'lucide-react';

const DemoBanner = ({ company = 'NexaTech Manufacturing' }) => {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-200 bg-gradient-to-r from-blue-50 via-violet-50 to-slate-50 px-4 py-2.5 text-xs text-slate-700">
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-violet-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
          <Sparkles className="h-3 w-3" /> Demonstration Dataset
        </span>
        <span>
          Viewing live MongoDB-persisted procurement records for <strong>{company}</strong>. All scoring & risk calculations run deterministically on backend data.
        </span>
      </div>
    </div>
  );
};

export default DemoBanner;
