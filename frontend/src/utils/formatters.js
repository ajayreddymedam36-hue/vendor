export const formatINR = (amount) => {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
};

export const formatCompactINR = (amount) => {
  const num = Number(amount || 0);
  if (num >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (num >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  if (num >= 1000) return `₹${(num / 1000).toFixed(1)}K`;
  return formatINR(num);
};

export const formatDate = (dateStr) => {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const getDaysRemaining = (dateStr) => {
  if (!dateStr) return null;
  return Math.ceil((new Date(dateStr).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
};

export const getRiskBadgeClasses = (category) => {
  switch (category) {
    case 'Critical':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'High':
      return 'bg-orange-100 text-orange-800 border-orange-200';
    case 'Medium':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    default:
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  }
};

export const getStatusBadgeClasses = (status) => {
  switch (status) {
    case 'Active':
    case 'Approved':
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Pending Approval':
    case 'Pending Review':
    case 'Reviewed':
    case 'Ordered':
    case 'Shipped':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Probation':
    case 'Delayed':
    case 'Expiring Soon':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Rejected':
    case 'Cancelled':
    case 'Blacklisted':
    case 'Expired':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
};
