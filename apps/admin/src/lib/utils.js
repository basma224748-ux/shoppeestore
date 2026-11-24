import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
	return twMerge(clsx(inputs));
}

export const money = (n) => `R$${Number(n || 0).toFixed(2)}`;

export const formatCurrency = (amount) => `R$${Number(amount || 0).toFixed(2)}`;

export const formatDate = (date) => {
	if (!date) return '';
	const d = new Date(date);
	if (isNaN(d.getTime())) return '';
	return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

export const resolveImage = (src) => {
	const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
	if (typeof src === 'string' && src.startsWith('/api/') && base) return base + src;
	return src;
};

// Product links must open the public storefront, not the admin panel, so they are
// built from this base instead of window.location (which is the admin domain).
const DEFAULT_STORE_URL = 'https://temubrshop.vercel.app';

export const storeUrl = () => (import.meta.env?.VITE_STORE_URL || DEFAULT_STORE_URL).replace(/\/+$/, '');

export const productLink = (product) => {
	const path = product?.productUrl || `/product/${product?.id}`;
	return /^https?:\/\//i.test(path) ? path : `${storeUrl()}${path}`;
};

export const slugify = (value) =>
	String(value || 'product')
		.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
		.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
		.slice(0, 140) || 'product';

export const downloadCsv = (filename, rows) => {
	if (rows.length === 0) return;
	const columns = Object.keys(rows[0]);
	const csv = [columns.join(','), ...rows.map((row) => columns.map((col) => JSON.stringify(row[col] ?? '')).join(','))].join('\n');
	const link = document.createElement('a');
	link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
	link.download = filename;
	link.click();
	setTimeout(() => URL.revokeObjectURL(link.href), 100);
};
