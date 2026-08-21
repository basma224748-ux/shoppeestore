import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate, downloadCsv } from '@/lib/utils';
import { Search, Download } from 'lucide-react';

const TransactionsPage = () => {
	const [transactions, setTransactions] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [filterType, setFilterType] = useState('all');
	const [filterStatus, setFilterStatus] = useState('all');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			setTransactions(await pb.collection('transactions').getFullList({ sort: '-created', expand: 'owner,admin' }));
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const unsubscribe = pb.collection('transactions').subscribe('*', () => load());
		return () => { unsubscribe.then?.(fn => fn()); };
	}, [load]);

	const filtered = transactions.filter((t) => {
		const q = search.toLowerCase();
		if (q && ![t.type, t.reason, t.transactionId, t.expand?.owner?.username, t.expand?.owner?.email].some((v) => String(v || '').toLowerCase().includes(q))) return false;
		if (filterType !== 'all' && t.type !== filterType) return false;
		if (filterStatus !== 'all' && t.status !== filterStatus) return false;
		return true;
	});

	const types = [...new Set(transactions.map((t) => t.type))];

	const exportData = () => {
		downloadCsv('transactions.csv', filtered.map((t) => ({
			id: t.id, type: t.type, amount: t.amount, previousValue: t.previousValue,
			newValue: t.newValue, reason: t.reason, status: t.status,
			transactionId: t.transactionId, customer: t.expand?.owner?.username || t.owner,
			admin: t.expand?.admin?.username || t.admin || '—', created: t.created,
		})));
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div className="flex items-center justify-between">
					<h1 className="text-2xl font-extrabold">Transaction History</h1>
					<button onClick={exportData} className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold hover:bg-secondary">
						<Download className="h-3.5 w-3.5" /> Export CSV
					</button>
				</div>
				<div className="flex flex-col gap-3 sm:flex-row">
					<div className="relative flex-1">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<input value={search} onChange={(e) => setSearch(e.target.value)}
							className="w-full rounded-xl border border-border bg-white pl-10 pr-4 py-2.5 text-sm outline-none focus:border-primary"
							placeholder="Search transactions..." />
					</div>
					<select value={filterType} onChange={(e) => setFilterType(e.target.value)}
						className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none">
						<option value="all">All Types</option>
						{types.map((t) => <option key={t} value={t}>{t}</option>)}
					</select>
					<select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
						className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none">
						<option value="all">All Status</option>
						<option value="complete">Complete</option>
						<option value="pending">Pending</option>
					</select>
				</div>
				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No transactions found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((t) => (
							<div key={t.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3 text-xs">
								<div className="min-w-0 flex-1">
									<p className="font-semibold">{t.type}</p>
									<p className="text-muted-foreground truncate">{t.expand?.owner?.username || t.expand?.owner?.email || '—'}</p>
									<p className="text-muted-foreground">{t.reason || '—'}</p>
								</div>
								<div className="text-right">
									<p className="font-bold text-primary">{money(t.amount)}</p>
									<p className="text-muted-foreground">{formatDate(t.created)}</p>
								</div>
							</div>
						))}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default TransactionsPage;
