import React from 'react';

export const ParabolLoader: React.FC<{ label?: string; className?: string }> = ({ label = 'Đang tải dữ liệu...', className = '' }) => <div className={`flex items-center gap-3 text-sm text-gray-500 ${className}`} role="status"><svg className="h-8 w-8 animate-parabol-draw text-[var(--track-primary,#cd1627)]" viewBox="0 0 64 64" fill="none" aria-hidden="true"><path d="M8 54C14 28 23 12 32 10C41 12 50 28 56 54" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/></svg>{label}</div>;
