import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';

const RepurchasesPage = () => {
	const [users, setUsers] = useState([]);
	const [orders, setOrders] = useState([]);
	const [repurchases, setRepurchases] = useState([]);
	const [loading, setLoading] = useState(true);
	const [form, setForm] = useState({ customerId: '', orderId: '', amount: '', reason: '' });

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

	const customers = users.filter((u) => !u.isAdmin);
	const customerOrders = orders.filter((o) => o.owner === form.customerId);

	const submit = async (e) => {
		e.preventDefault();
		try {
			await pb.send('/api/admin/repurchase', {
				method: 'POST',
				body: { customerId: form.customerId, orderId: form.orderId, amount: Number(form.amount), reason: form.reason },
			});
			setForm({ customerId: '', orderId: '', amount: '', reason: '' });
			load();
		} catch (err) {
			console.error(err);
		}
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Repurchase Manager</h1>

				<form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-white p-4">
					<h3 className="text-sm font-bold">Create Repurchase</h3>
					<select required value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value, orderId: '' })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary">
						<option value="">Select customer</option>
						{customers.map((u) => <option key={u.id} value={u.id}>{u.username || u.email}</option>)}
					</select>
					<select required value={form.orderId} onChange={(e) => setForm({ ...form, orderId: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary">
						<option value="">Select purchase</option>
						{customerOrders.map((o) => <option key={o.id} value={o.id}>{o.titleSnapshot} · {money(o.total)}</option>)}
					</select>
					<input required type="number" min="0.01" step="0.01" placeholder="Repurchase amount"
						value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					<input required placeholder="Reason (required)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					<button type="submit" className="w-full rounded-xl brand-gradient py-2.5 text-sm font-bold text-white">Confirm Repurchase</button>
				</form>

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
		</AdminLayout>
	);
};

export default RepurchasesPage;
