import React from 'react';

const Badge = ({ children, className = 'bg-slate-100 text-slate-700 border-slate-200' }) => {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${className}`}>
      {children}
    </span>
  );
};

export default Badge;
