import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';
import { X } from 'lucide-react';

const statusLabels = { pending: 'Pendente', complete: 'Concluído', pickup: 'Em separação', repurchased: 'Recomprado' };

const RepurchasesPage = () => {
	const [users, setUsers] = useState([]);
	const [orders, setOrders] = useState([]);
	const [repurchases, setRepurchases] = useState([]);
	const [loading, setLoading] = useState(true);
	const [target, setTarget] = useState(null);
	const [amount, setAmount] = useState('');
	const [reason, setReason] = useState('');
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	const [success, setSuccess] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [u, o, r] = await Promise.all([
				pb.collection('users').getFullList({ sort: '-created' }),
				pb.collection('orders').getFullList({ sort: '-created' }),
				pb.collection('repurchases').getFullList({ sort: '-created', expand: 'owner,admin' }),
			]);
			setUsers(u);
			setOrders(o);
			setRepurchases(r);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const subs = ['repurchases', 'orders', 'users'].map((col) =>
			pb.collection(col).subscribe('*', () => load())
		);
		return () => subs.forEach((s) => s.then?.((fn) => fn()));
	}, [load]);

	const customerIds = new Set(orders.map((o) => o.owner));
	const customersWithOrders = users
		.filter((u) => !u.isAdmin && customerIds.has(u.id))
		.map((u) => ({ ...u, orders: orders.filter((o) => o.owner === u.id) }))
		.filter((u) => u.orders.length > 0);

	const openRepurchase = (customer, order) => {
		setTarget({ customer, order });
		setAmount(String(order.total ?? ''));
		setReason('');
		setError('');
		setSuccess('');
	};

	const closeModal = () => {
		if (saving) return;
		setTarget(null);
		setError('');
	};

	const submit = async (e) => {
		e.preventDefault();
		if (!target) return;
		setError('');
		setSaving(true);
		try {
			await pb.send('/api/admin/repurchase', {
				method: 'POST',
				body: {
					customerId: target.customer.id,
					orderId: target.order.id,
					amount: Number(amount),
					reason: reason.trim(),
				},
			});
			setSuccess(`Repurchase completed for ${target.customer.username || target.customer.email}.`);
			setTarget(null);
			load();
		} catch (err) {
			setError(err?.response?.message || err?.message || 'Repurchase failed');
		} finally {
			setSaving(false);
		}
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Repurchase Manager</h1>

				{success && (
					<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
						{success}
					</div>
				)}

				<div className="space-y-2">
					<h3 className="text-sm font-bold">Customers with Purchases</h3>
					{loading ? (
						<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
					) : customersWithOrders.length === 0 ? (
						<p className="py-12 text-center text-sm text-muted-foreground">No customer purchases yet.</p>
					) : (
						<div className="space-y-3">
							{customersWithOrders.map((customer) => (
								<div key={customer.id} className="rounded-2xl border border-border bg-white p-3">
									<div className="flex items-center justify-between border-b border-border pb-2">
										<div>
											<p className="text-sm font-bold">{customer.username || customer.email}</p>
											<p className="text-xs text-muted-foreground">{customer.email}</p>
										</div>
										<span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary">
											{customer.orders.length} purchase{customer.orders.length === 1 ? '' : 's'}
										</span>
									</div>
									<div className="mt-2 space-y-2">
										{customer.orders.map((order) => {
											const done = order.status === 'repurchased';
											return (
												<div key={order.id} className="flex items-center gap-3 rounded-xl border border-border p-2 text-xs">
													{order.imageSnapshot && <img src={order.imageSnapshot} alt="" className="h-10 w-10 rounded-lg object-cover" />}
													<div className="min-w-0 flex-1">
														<p className="truncate font-semibold">{order.titleSnapshot}</p>
														<p className="text-muted-foreground">{formatDate(order.created)} · {statusLabels[order.status] || order.status}</p>
													</div>
													<p className="shrink-0 font-bold text-primary">{money(order.total)}</p>
													<button
														type="button"
														disabled={done}
														onClick={() => openRepurchase(customer, order)}
														className="shrink-0 rounded-lg brand-gradient px-3 py-1.5 text-[11px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
														title={done ? 'This product was already repurchased' : 'Repurchase for this customer'}
													>
														{done ? 'Repurchased' : 'Repurchase'}
													</button>
												</div>
											);
										})}
									</div>
								</div>
							))}
						</div>
					)}
				</div>

				<h3 className="text-sm font-bold">Repurchase History</h3>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : repurchases.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">No repurchases yet.</p>
				) : (
					<div className="space-y-2">
						{repurchases.map((r) => (
							<div key={r.id} className="rounded-xl border border-border bg-white p-3 text-xs">
								<div className="flex items-center justify-between">
									<p className="font-semibold">{r.expand?.owner?.username || r.owner}</p>
									<span className={`rounded-full px-2 py-0.5 font-bold ${r.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700' : r.status === 'PENDING' ? 'bg-orange-50 text-orange-700' : 'bg-red-50 text-red-700'}`}>{r.status}</span>
								</div>
								<div className="mt-2 grid grid-cols-3 gap-2">
									<div><p className="text-muted-foreground">Amount</p><p className="font-bold text-primary">{money(r.amount)}</p></div>
									<div><p className="text-muted-foreground">Previous Vault</p><p className="font-semibold">{money(r.previousVault)}</p></div>
									<div><p className="text-muted-foreground">New Vault</p><p className="font-semibold">{money(r.newVault)}</p></div>
								</div>
								<p className="mt-1 text-muted-foreground">Admin: {r.expand?.admin?.username || '—'} · {r.reason} · {formatDate(r.created)}</p>
							</div>
						))}
					</div>
				)}
			</div>

			{target && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<div className="flex items-start justify-between">
							<div>
								<p className="text-xs font-bold uppercase tracking-wider text-primary">Repurchase</p>
								<p className="mt-1 text-sm font-bold">{target.order.titleSnapshot}</p>
								<p className="text-xs text-muted-foreground">
									Customer: {target.customer.username || target.customer.email}
								</p>
							</div>
							<button type="button" onClick={closeModal}><X className="h-5 w-5 text-muted-foreground" /></button>
						</div>
						<label className="mt-4 block text-xs font-bold text-muted-foreground">Repurchase amount</label>
						<input required type="number" min="0.01" step="0.01" value={amount}
							onChange={(e) => setAmount(e.target.value)}
							className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<label className="mt-3 block text-xs font-bold text-muted-foreground">Reason (required)</label>
						<input required placeholder="Reason" value={reason}
							onChange={(e) => setReason(e.target.value)}
							className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						{error && <p className="mt-2 text-xs font-bold text-red-500">{error}</p>}
						<div className="mt-4 flex justify-end gap-2">
							<button type="button" onClick={closeModal} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
							<button type="submit" disabled={saving || !reason.trim() || !(Number(amount) > 0)}
								className="rounded-xl brand-gradient px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
								{saving ? 'Saving...' : 'Confirm Repurchase'}
							</button>
						</div>
					</form>
				</div>
			)}
		</AdminLayout>
	);
};

export default RepurchasesPage;
