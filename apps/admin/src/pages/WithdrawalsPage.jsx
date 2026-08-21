import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';
import { Search, X, ToggleLeft, ToggleRight } from 'lucide-react';

const statusLabels = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected', processed: 'Processed' };
const statusTone = (s) => {
	if (s === 'approved') return 'bg-emerald-50 text-emerald-700';
	if (s === 'rejected') return 'bg-red-50 text-red-700';
	if (s === 'processed') return 'bg-blue-50 text-blue-700';
	return 'bg-orange-50 text-orange-700';
};

const WithdrawalsPage = () => {
	const { isMainAdmin } = useAuth();
	const [withdrawals, setWithdrawals] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [settings, setSettings] = useState(null);
	const [rejectModal, setRejectModal] = useState(null);
	const [rejectReason, setRejectReason] = useState('');
	const [processingId, setProcessingId] = useState(null);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [w, s] = await Promise.all([
				pb.collection('withdrawals').getFullList({ sort: '-created', expand: 'owner' }),
				pb.send('/api/admin/settings').catch(() => null),
			]);
			setWithdrawals(w);
			if (s) setSettings(s);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const unsubscribe = pb.collection('withdrawals').subscribe('*', () => load());
		return () => { unsubscribe.then?.(fn => fn()); };
	}, [load]);

	const [approvingId, setApprovingId] = useState(null);

	const approve = async (id) => {
		setApprovingId(id);
		try {
			await pb.send('/api/admin/withdrawals/approve', {
				method: 'POST',
				body: { withdrawalId: id },
			});
			load();
		} catch (err) {
			console.error(err);
		} finally {
			setApprovingId(null);
		}
	};

	const process = async (id) => {
		setProcessingId(id);
		try {
			await pb.send('/api/admin/withdrawals/process', {
				method: 'POST',
				body: { withdrawalId: id },
			});
			load();
		} catch (err) {
			console.error(err);
		} finally {
			setProcessingId(null);
		}
	};

	const [rejecting, setRejecting] = useState(false);

	const reject = async () => {
		if (!rejectModal || !rejectReason.trim()) return;
		setRejecting(true);
		try {
			await pb.send('/api/admin/withdrawals/reject', {
				method: 'POST',
				body: { withdrawalId: rejectModal.id, reason: rejectReason.trim() },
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

	const toggleWithdrawals = async () => {
		if (!settings) return;
		try {
			await pb.send('/api/admin/settings', {
				method: 'POST',
				body: { withdrawalsEnabled: !settings.withdrawalsEnabled },
			});
			setSettings({ ...settings, withdrawalsEnabled: !settings.withdrawalsEnabled });
		} catch (err) {
			console.error(err);
		}
	};

	const filtered = withdrawals.filter((w) => {
		const q = search.toLowerCase();
		if (!q) return true;
		return [w.fullName, w.pixKey, w.id, w.expand?.owner?.username, w.expand?.owner?.email, w.transactionId].some((v) => String(v || '').toLowerCase().includes(q));
	});

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div className="flex items-center justify-between">
					<h1 className="text-2xl font-extrabold">Withdrawals</h1>
					{isMainAdmin && settings && (
						<button onClick={toggleWithdrawals}
							className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold ${settings.withdrawalsEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
							{settings.withdrawalsEnabled ? <ToggleRight className="h-5 w-5" /> : <ToggleLeft className="h-5 w-5" />}
							Withdrawals {settings.withdrawalsEnabled ? 'ON' : 'OFF'}
						</button>
					)}
				</div>
				<input value={search} onChange={(e) => setSearch(e.target.value)}
					className="w-full rounded-xl border border-border bg-white px-4 py-2.5 text-sm outline-none focus:border-primary"
					placeholder="Search by name, PIX key, ID, customer..." />

				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No withdrawals found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((w) => (
							<div key={w.id} className="rounded-xl border border-border bg-white p-3 text-xs">
								<div className="flex items-center justify-between">
									<div>
										<p className="font-semibold">{w.fullName} · {w.pixKey}</p>
										<p className="text-muted-foreground">{w.expand?.owner?.username || w.owner}</p>
									</div>
									<div className="text-right">
										<p className="font-bold text-primary">{money(w.amount)}</p>
										<span className={`inline-block rounded-full px-2 py-0.5 font-bold ${statusTone(w.status)}`}>{statusLabels[w.status] || w.status}</span>
									</div>
								</div>
								{w.rejectionReason && <p className="mt-2 rounded-lg bg-red-50 p-2 text-red-700">Reason: {w.rejectionReason}</p>}
								<div className="mt-2 flex items-center justify-between">
									<p className="text-muted-foreground">{formatDate(w.created)}</p>
									<div className="flex gap-2">											{w.status === 'pending' && (
												<>
													<button onClick={() => approve(w.id)} disabled={approvingId === w.id}
														className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600 disabled:opacity-60">
														{approvingId === w.id ? 'Approving...' : 'Approve'}
													</button>
													<button onClick={() => setRejectModal(w)} className="rounded-lg bg-red-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-600">Reject</button>
												</>
											)}
										{w.status === 'approved' && (
											<button onClick={() => process(w.id)} disabled={processingId === w.id}
												className="rounded-lg bg-blue-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-blue-600 disabled:opacity-60">
												{processingId === w.id ? 'Processing...' : 'Process'}
											</button>
										)}
									</div>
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
								<p className="text-xs font-bold uppercase tracking-wider text-destructive">Reject Withdrawal</p>
								<p className="mt-1 text-sm font-bold">{money(rejectModal.amount)} — {rejectModal.fullName}</p>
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

export default WithdrawalsPage;
