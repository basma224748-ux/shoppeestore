import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { formatDate, downloadCsv } from '@/lib/utils';
import { Search, Download } from 'lucide-react';

const AuditLogsPage = () => {
	const { isMainAdmin } = useAuth();
	const [logs, setLogs] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [filterAction, setFilterAction] = useState('all');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			setLogs(await pb.collection('audit_logs').getFullList({ sort: '-created', expand: 'admin' }));
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const unsub = pb.collection('audit_logs').subscribe('*', () => load());
		return () => unsub.then?.((fn) => fn());
	}, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const actions = [...new Set(logs.map((l) => l.action))];

	const filtered = logs.filter((l) => {
		const q = search.toLowerCase();
		if (q && ![l.action, l.target, l.reason, l.transactionId, l.expand?.admin?.username].some((v) => String(v || '').toLowerCase().includes(q))) return false;
		if (filterAction !== 'all' && l.action !== filterAction) return false;
		return true;
	});

	const exportData = () => {
		downloadCsv('audit_logs.csv', filtered.map((l) => ({
			id: l.id, admin: l.expand?.admin?.username || l.admin, action: l.action,
			target: l.target, reason: l.reason, result: l.result,
			transactionId: l.transactionId, created: l.created,
		})));
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div className="flex items-center justify-between">
					<h1 className="text-2xl font-extrabold">Audit Logs</h1>
					<button onClick={exportData} className="flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold hover:bg-secondary">
						<Download className="h-3.5 w-3.5" /> Export CSV
					</button>
				</div>
				<div className="flex flex-col gap-3 sm:flex-row">
					<div className="relative flex-1">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<input value={search} onChange={(e) => setSearch(e.target.value)}
							className="w-full rounded-xl border border-border bg-white pl-10 pr-4 py-2.5 text-sm outline-none focus:border-primary"
							placeholder="Search audit logs..." />
					</div>
					<select value={filterAction} onChange={(e) => setFilterAction(e.target.value)}
						className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none">
						<option value="all">All Actions</option>
						{actions.map((a) => <option key={a} value={a}>{a}</option>)}
					</select>
				</div>
				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No audit logs found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((l) => (
							<div key={l.id} className="rounded-xl border border-border bg-white p-3 text-xs">
								<div className="flex items-center justify-between">
									<div className="flex items-center gap-2">
										<span className="rounded-full bg-primary/10 px-2 py-0.5 font-bold text-primary">{l.action}</span>
										<span className={`rounded-full px-2 py-0.5 font-bold ${l.result === 'SUCCESS' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{l.result}</span>
									</div>
									<p className="text-muted-foreground">{formatDate(l.created)}</p>
								</div>
								<div className="mt-2 grid grid-cols-2 gap-2">
									<p className="text-muted-foreground">Admin: {l.expand?.admin?.username || '—'}</p>
									<p className="text-muted-foreground">Target: {l.target || '—'}</p>
								</div>
								{l.reason && <p className="mt-1 text-muted-foreground">Reason: {l.reason}</p>}
								{l.transactionId && <p className="mt-1 text-muted-foreground">TxID: {l.transactionId}</p>}
							</div>
						))}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default AuditLogsPage;
