import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { formatDate } from '@/lib/utils';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';

const InvitationCodesPage = () => {
	const { isMainAdmin } = useAuth();
	const [items, setItems] = useState([]);
	const [users, setUsers] = useState([]);
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [form, setForm] = useState({ code: '', expiresInDays: 30 });

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [inv, u] = await Promise.all([
				pb.send('/api/admin/invitations'),
				pb.collection('users').getFullList({ sort: '-created' }),
			]);
			setItems(inv.items || []);
			setUsers(u);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => { load(); }, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const adminName = (id) => users.find((u) => u.id === id)?.username || users.find((u) => u.id === id)?.email || '—';

	const create = async () => {
		setBusy(true);
		try {
			await pb.send('/api/admin/invitations', {
				method: 'POST',
				body: { code: form.code.trim(), expiresInDays: Number(form.expiresInDays) || 30 },
			});
			setForm({ code: '', expiresInDays: 30 });
			load();
		} catch (err) {
			console.error(err);
		} finally { setBusy(false); }
	};

	const remove = async (id) => {
		try {
			await pb.send('/api/admin/invitations/delete', { method: 'POST', body: { inviteId: id } });
			load();
		} catch (err) {
			console.error(err);
		}
	};

	const copy = async (code) => {
		try {
			await navigator.clipboard.writeText(code);
		} catch { /* ignore */ }
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Invitation Codes</h1>

				{/* Create Form */}
				<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
					<h3 className="text-sm font-bold">Create New Invitation Code</h3>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
						<input placeholder="Custom code (optional — auto-generated if blank)" value={form.code}
							onChange={(e) => setForm({ ...form, code: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary sm:col-span-2" />
						<input type="number" min={1} max={365} placeholder="Expires in days" value={form.expiresInDays}
							onChange={(e) => setForm({ ...form, expiresInDays: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					</div>
					<button onClick={create} disabled={busy}
						className="flex w-full items-center justify-center gap-2 rounded-xl brand-gradient py-2.5 text-sm font-bold text-white disabled:opacity-60">
						<Plus className="h-4 w-4" /> Create Code
					</button>
				</div>

				{/* List */}
				<h3 className="text-sm font-bold">All Codes ({items.length})</h3>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
				) : items.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">No invitation codes found.</p>
				) : (
					<div className="space-y-2">
						{items.map((inv) => {
							const expired = !inv.used && inv.expiresAt && Date.parse(inv.expiresAt) <= Date.now();
							return (
								<div key={inv.id} className="rounded-xl border border-border bg-white p-3 text-xs">
									<div className="flex items-center justify-between gap-3">
								<div className="min-w-0">
									<p className="font-mono text-sm font-bold text-primary">{inv.code}</p>
									<p className="mt-0.5 text-muted-foreground">
										Created {inv.created ? formatDate(inv.created) : '—'} · by {adminName(inv.adminId)}
									</p>
									<p className="text-muted-foreground">
										Expires {inv.expiresAt ? formatDate(inv.expiresAt) : '—'}
									</p>
									{inv.used && (
										<p className="text-muted-foreground">
											Used by <span className="font-semibold text-foreground">{inv.usedByUsername || '—'}</span>{inv.usedAt ? ` on ${formatDate(inv.usedAt)}` : ''}
										</p>
									)}
								</div>
										<div className="flex shrink-0 items-center gap-1">
											<span className={`mr-1 rounded-lg px-2 py-1 font-bold ${inv.used ? 'bg-secondary text-muted-foreground' : expired ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
												{inv.used ? 'Used' : expired ? 'Expired' : 'Available'}
											</span>
											<button onClick={() => copy(inv.code)} title="Copy code"
												className="rounded-lg border border-border px-2 py-1 hover:bg-secondary"><Copy className="h-3.5 w-3.5" /></button>
											<button onClick={() => remove(inv.id)} title="Delete code"
												className="rounded-lg border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default InvitationCodesPage;