import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';
import { Search, X } from 'lucide-react';

const statusLabels = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
const statusTone = (s) => {
	if (s === 'approved') return 'bg-emerald-50 text-emerald-700';
	if (s === 'rejected') return 'bg-red-50 text-red-700';
	return 'bg-orange-50 text-orange-700';
};

const DepositsPage = () => {
	const [deposits, setDeposits] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [approvingId, setApprovingId] = useState(null);
	const [rejectModal, setRejectModal] = useState(null);
	const [rejectReason, setRejectReason] = useState('');
	const [rejecting, setRejecting] = useState(false);
	const [settings, setSettings] = useState(null);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [list, s] = await Promise.all([
				pb.collection('deposits').getFullList({ sort: '-created', expand: 'owner' }),
				pb.send('/api/admin/settings').catch(() => null),
			]);
			setDeposits(list);
			if (s) setSettings(s);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const unsubscribe = pb.collection('deposits').subscribe('*', () => load());
		return () => { unsubscribe.then?.(fn => fn()); };
	}, [load]);

	const approve = async (id) => {
		setApprovingId(id);
		try {
			await pb.send('/api/admin/deposits/approve', { method: 'POST', body: { depositId: id } });
			load();
		} catch (err) {
			console.error(err);
		} finally {
			setApprovingId(null);
		}
	};

	const reject = async () => {
		if (!rejectModal || !rejectReason.trim()) return;
		setRejecting(true);
		try {
			await pb.send('/api/admin/deposits/reject', {
				method: 'POST',
				body: { depositId: rejectModal.id, reason: rejectReason.trim() },
			});
			setRejectModal(null);
			setRejectReason('');
			load();
		} catch (err) {
			console.error(err);
		} finally {
			setRejecting(false);
		}
	};

	const filtered = deposits.filter((d) => {
		const q = search.toLowerCase();
		if (!q) return true;
		return [d.method, d.pixKey, d.id, d.expand?.owner?.username, d.expand?.owner?.email, String(d.amount)].some((v) => String(v || '').toLowerCase().includes(q));
	});

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div>
					<h1 className="text-2xl font-extrabold">Deposits</h1>
					<p className="text-sm text-muted-foreground">Confirm customer bank / PIX deposits — approving credits the balance</p>
				</div>

				{settings?.pixAutoConfirm && (!settings.pixWebhookConfigured || !settings.pixAsaasConfigured) && (
					<div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
						<p className="font-bold">⚠️ PIX Auto-Confirm is ON but the webhook is not fully configured.</p>
						<ul className="mt-1 list-disc pl-4">
							{!settings.pixWebhookConfigured && <li>Set the <code>PIX_WEBHOOK_SECRET</code> env var on the PocketBase server — webhooks will be rejected without it.</li>}
							{!settings.pixAsaasConfigured && <li>Set <code>PIX_ASAAS_API_KEY</code> (+ <code>PIX_ASAAS_BASE_URL</code>) so deposits get a real PIX charge with exact payment matching.</li>}
						</ul>
					</div>
				)}
				<input value={search} onChange={(e) => setSearch(e.target.value)}
					className="w-full rounded-xl border border-border bg-white px-4 py-2.5 text-sm outline-none focus:border-primary"
					placeholder="Search by method, PIX key, ID, customer, amount..." />

				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No deposits found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((d) => (
							<div key={d.id} className="rounded-xl border border-border bg-white p-3 text-xs">
								<div className="flex items-center justify-between">
									<div>
										<p className="font-semibold">{d.method || 'PIX'}{d.pixKey ? ` · ${d.pixKey}` : ''}</p>
										<p className="text-muted-foreground">{d.expand?.owner?.username || d.owner}</p>
									</div>
									<div className="text-right">
										<p className="font-bold text-primary">{money(d.amount)}</p>
										<span className={`inline-block rounded-full px-2 py-0.5 font-bold ${statusTone(d.status)}`}>{statusLabels[d.status] || d.status}</span>
										{d.paymentId && <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{d.paymentId}</p>}
									</div>
								</div>
								{d.rejectionReason && <p className="mt-2 rounded-lg bg-red-50 p-2 text-red-700">Reason: {d.rejectionReason}</p>}
								<div className="mt-2 flex items-center justify-between">
									<p className="text-muted-foreground">{formatDate(d.created)}</p>
									{d.status === 'pending' && (
										<div className="flex gap-2">
											<button onClick={() => approve(d.id)} disabled={approvingId === d.id}
												className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600 disabled:opacity-60">
												{approvingId === d.id ? 'Approving...' : 'Approve & Credit'}
											</button>
											<button onClick={() => setRejectModal(d)} className="rounded-lg bg-red-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-600">Reject</button>
										</div>
									)}
								</div>
							</div>
						))}
					</div>
				)}
			</div>

			{/* Reject Modal */}
			{rejectModal && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<div className="flex items-start justify-between">
							<div>
								<p className="text-xs font-bold uppercase tracking-wider text-destructive">Reject Deposit</p>
								<p className="mt-1 text-sm font-bold">{money(rejectModal.amount)} — {rejectModal.expand?.owner?.username || rejectModal.owner}</p>
							</div>
							<button onClick={() => setRejectModal(null)}><X className="h-5 w-5 text-muted-foreground" /></button>
						</div>
						<label className="mt-4 block text-xs font-bold text-muted-foreground">Rejection Reason (required)</label>
						<textarea required value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
							className="mt-2 min-h-24 w-full rounded-xl border border-border p-3 text-sm outline-none focus:border-primary"
							placeholder="Enter reason for rejection..." />
						<div className="mt-4 flex justify-end gap-2">
							<button onClick={() => setRejectModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
							<button onClick={reject} disabled={!rejectReason.trim() || rejecting} className="rounded-xl bg-destructive px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
								{rejecting ? 'Rejecting...' : 'Reject'}
							</button>
						</div>
					</div>
				</div>
			)}
		</AdminLayout>
	);
};

export default DepositsPage;