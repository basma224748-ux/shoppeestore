import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';
import { Search } from 'lucide-react';

const statusLabels = { pending: 'Pendente', complete: 'Concluído', pickup: 'Em separação', repurchased: 'Recomprado' };
const statusTone = (s) => s === 'complete' ? 'bg-emerald-50 text-emerald-700' : s === 'repurchased' ? 'bg-blue-50 text-blue-700' : 'bg-orange-50 text-orange-700';

const PurchasesPage = () => {
	const [orders, setOrders] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			setOrders(await pb.collection('orders').getFullList({ sort: '-created', expand: 'owner' }));
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const unsubscribe = pb.collection('orders').subscribe('*', () => load());
		return () => { unsubscribe.then?.(fn => fn()); };
	}, [load]);

	const updateStatus = async (orderId, status) => {
		try {
			await pb.collection('orders').update(orderId, { status });
			load();
		} catch { /* ignore */ }
	};

	const filtered = orders.filter((o) => {
		const q = search.toLowerCase();
		if (!q) return true;
		return [o.titleSnapshot, o.id, o.expand?.owner?.username, o.expand?.owner?.email, o.transactionId].some((v) => String(v || '').toLowerCase().includes(q));
	});

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Purchases</h1>
				<input value={search} onChange={(e) => setSearch(e.target.value)}
					className="w-full rounded-xl border border-border bg-white px-4 py-2.5 text-sm outline-none focus:border-primary"
					placeholder="Search by product, customer, ID..." />
				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No purchases found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((o) => (
							<div key={o.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3 text-xs">
								{o.imageSnapshot && <img src={o.imageSnapshot} alt="" className="h-12 w-12 rounded-lg object-cover" />}
								<div className="min-w-0 flex-1">
									<p className="truncate font-semibold">{o.titleSnapshot}</p>
									<p className="text-muted-foreground">{o.expand?.owner?.username || o.expand?.owner?.email || o.owner}</p>
								</div>
								<span className={`shrink-0 rounded-full px-2 py-1 font-bold ${statusTone(o.status)}`}>{statusLabels[o.status] || o.status}</span>
								<p className="shrink-0 font-bold text-primary">{money(o.total)}</p>
								<select value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)}
									className="shrink-0 rounded-lg border border-border px-2 py-1 text-xs">
									{Object.entries(statusLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
								</select>
							</div>
						))}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default PurchasesPage;
