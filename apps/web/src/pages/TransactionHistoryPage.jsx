import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';

const TransactionHistoryPage = () => {
    const { t } = useTranslation();
	const { user } = useAuth();
	const [transactions, setTransactions] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [filterType, setFilterType] = useState('all');
	const [page, setPage] = useState(1);
	const perPage = 20;

	useEffect(() => {
		pb.collection('transactions')
			.getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' })
			.then(setTransactions)
			.catch(() => {})
			.finally(() => setLoading(false));
	}, [user.id]);

	const filtered = transactions.filter((t) => {
		const q = search.toLowerCase();
		if (q && ![t.type, t.reason, t.transactionId, String(t.amount)].some((v) => String(v || '').toLowerCase().includes(q))) return false;
		if (filterType !== 'all' && t.type !== filterType) return false;
		return true;
	});

	const types = [...new Set(transactions.map((t) => t.type))];
	const paged = filtered.slice((page - 1) * perPage, page * perPage);
	const totalPages = Math.ceil(filtered.length / perPage);

	const typeTone = (type) => {
		if (type?.includes('increase') || type === 'repurchase') return 'text-emerald-600';
		if (type?.includes('decrease') || type === 'purchase' || type === 'withdrawal') return 'text-red-600';
		return 'text-primary';
	};

	return (
		<AppShell title="Histórico de Transações">
			<Helmet>
				<title>Histórico de Transações — Shopee</title>
				<meta name="description" content="Veja todas as suas transações, incluindo compras, alterações de saldo e saques." />
			</Helmet>
			<div className="space-y-3 p-3">
				<input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
					className="w-full rounded-xl border border-input px-4 py-2.5 text-sm"
					placeholder={t("transactions.search")} />
				<div className="flex gap-2 overflow-x-auto">							<button onClick={() => { setFilterType('all'); setPage(1); }}
								className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${filterType === 'all' ? 'brand-gradient text-white' : 'bg-secondary'}`}>{t("transactions.all")}</button>
					{types.map((t) => (
						<button key={t} onClick={() => { setFilterType(t); setPage(1); }}
							className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold capitalize ${filterType === t ? 'brand-gradient text-white' : 'bg-secondary'}`}>{t}</button>
					))}
				</div>
				{loading ? (
					<div className="h-24 animate-pulse rounded-2xl bg-muted" />
				) : paged.length === 0 ? (									<p className="py-16 text-center text-sm text-muted-foreground">{t("transactions.none")}</p>
				) : (
					<div className="space-y-2">
						{paged.map((t) => (
							<div key={t.id} className="rounded-2xl border border-border bg-white p-3">
								<div className="flex items-center justify-between">
									<div className="min-w-0 flex-1">
										<p className="text-sm font-semibold capitalize">{t.type?.replace(/_/g, ' ')}</p>
										<p className="text-xs text-muted-foreground">{t.reason || '—'}</p>
									</div>
									<p className={`text-sm font-extrabold ${typeTone(t.type)}`}>
										{t.type?.includes('decrease') || t.type === 'purchase' || t.type === 'withdrawal' ? '-' : '+'}{money(t.amount)}
									</p>
								</div>
								<div className="mt-2 flex items-center justify-between text-[11px] text-muted-foreground">
									<span>{t.previousValue !== undefined && t.newValue !== undefined ? `${money(t.previousValue)} → ${money(t.newValue)}` : ''}</span>
									<span>{new Date(t.created).toLocaleString('pt-BR')}</span>
								</div>
							</div>
						))}
					</div>
				)}
				{totalPages > 1 && (
					<div className="flex items-center justify-center gap-3">									<button disabled={page <= 1} onClick={() => setPage((p) => p - 1)}
										className="rounded-xl border border-border px-3 py-2 text-xs font-bold disabled:opacity-40">{t("transactions.prev")}</button>
									<span className="text-xs text-muted-foreground">Página {page} de {totalPages}</span>
									<button disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}
										className="rounded-xl border border-border px-3 py-2 text-xs font-bold disabled:opacity-40">{t("transactions.next")}</button>
					</div>
				)}
			</div>
		</AppShell>
	);
};

export default TransactionHistoryPage;
