import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';
import { Search, WalletCards, X, TrendingDown } from 'lucide-react';

const MAX_BALANCE_DECREASE = 10000;

const BalancePage = () => {
	const [users, setUsers] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [modal, setModal] = useState(null);
	const [form, setForm] = useState({ amount: '', reason: '' });

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('users').getFullList({ sort: '-created' });
			setUsers(list.filter((u) => !u.isAdmin));
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const subs = ['users', 'transactions'].map((col) =>
			pb.collection(col).subscribe('*', () => load())
		);
		return () => subs.forEach((s) => s.then?.((fn) => fn()));
	}, [load]);

	const submit = async (e) => {
		e.preventDefault();
		if (!modal) return;
		const raw = Number(form.amount);
		if (!Number.isFinite(raw) || raw === 0) return;
		// Direction comes from the button; accept typed negatives like -80 as 80.
		const amt = Math.abs(raw);
		const change = modal.changeType === 'decrease' ? -amt : amt;
		try {
			await pb.send('/api/admin/balance', {
				method: 'POST',
				body: { userId: modal.id, change, reason: form.reason.trim() },
			});
			setModal(null);
			load();
		} catch (err) {
			console.error(err);
		}
	};

	const previewChange = modal
		? (modal.changeType === 'decrease' ? -1 : 1) * Math.abs(Number(form.amount || 0))
		: 0;
	const previewNext = modal ? Number(modal.balance || 0) + previewChange : 0;
	const overDecrease = modal?.changeType === 'decrease'
		&& (Math.abs(Number(form.amount)) > MAX_BALANCE_DECREASE || previewNext < 0);

	const filtered = users.filter((u) => {
		const q = search.toLowerCase();
		if (!q) return true;
		return [u.username, u.email, u.id].some((v) => String(v || '').toLowerCase().includes(q));
	});

	const totalBalance = users.reduce((s, u) => s + Number(u.balance || 0), 0);
	const totalVault = users.reduce((s, u) => s + Number(u.vault || 0), 0);

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Balance & Wallet</h1>
				<div className="grid grid-cols-2 gap-3">
					<div className="rounded-2xl border border-border bg-white p-4"><p className="text-xs text-muted-foreground">Total Balance</p><p className="text-xl font-extrabold text-primary">{money(totalBalance)}</p></div>
					<div className="rounded-2xl border border-border bg-white p-4"><p className="text-xs text-muted-foreground">Total Vault</p><p className="text-xl font-extrabold text-primary">{money(totalVault)}</p></div>
				</div>
				<input value={search} onChange={(e) => setSearch(e.target.value)}
					className="w-full rounded-xl border border-border bg-white px-4 py-2.5 text-sm outline-none focus:border-primary"
					placeholder="Search customers..." />
				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No customers found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((u) => (
							<div key={u.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3">
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-semibold">{u.username || u.email}</p>
									<p className="text-xs text-muted-foreground">Balance: {money(u.balance)} · Vault: {money(u.vault)}</p>
								</div>
								<div className="flex shrink-0 gap-1">
									<button onClick={() => { setModal({ ...u, changeType: 'increase' }); setForm({ amount: '', reason: '' }); }}
										className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-600">Increase</button>
									<button onClick={() => { setModal({ ...u, changeType: 'decrease' }); setForm({ amount: '', reason: '' }); }}
										className="rounded-lg bg-red-500 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-600">Decrease</button>
								</div>
							</div>
						))}
					</div>
				)}
			</div>

			{modal && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<div className="flex items-start justify-between">
							<div>
								<p className="text-xs font-bold uppercase tracking-wider text-primary">
									{modal.changeType === 'increase' ? 'Increase' : 'Decrease'} Balance
								</p>
								<p className="mt-1 text-sm font-bold">{modal.username || modal.email}</p>
								<p className="text-xs text-muted-foreground">Current: {money(modal.balance)}</p>
							</div>
							<button type="button" onClick={() => setModal(null)}><X className="h-5 w-5 text-muted-foreground" /></button>
						</div>
						<div className="mt-4 rounded-xl bg-muted p-3 text-xs">
							<p>Customer: {modal.username || modal.email}</p>
							<p>Previous Balance: {money(modal.balance)}</p>
							<p>Change: {previewChange >= 0 ? '+' : ''}{money(previewChange)}</p>
							<p className={`font-bold ${previewNext < 0 ? 'text-red-500' : 'text-primary'}`}>New Balance: {money(previewNext)}</p>
							{overDecrease && (
								<p className="mt-1 flex items-center gap-1 font-bold text-red-500">
									<TrendingDown className="h-3.5 w-3.5" />
									{Number(form.amount) > MAX_BALANCE_DECREASE
										? `Maximum decrease is ${money(MAX_BALANCE_DECREASE)}`
										: 'Amount exceeds current balance'}
								</p>
							)}
						</div>
						<label className="mt-4 block text-xs font-bold text-muted-foreground">Amount</label>
						<input autoFocus required type="number" step="0.01"
							title="Direction is set by the Increase/Decrease button — a minus sign is accepted and ignored"
							placeholder="0.00"
							className="mt-2 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary"
							value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
						<label className="mt-3 block text-xs font-bold text-muted-foreground">Reason (required)</label>
						<textarea required className="mt-2 min-h-20 w-full rounded-xl border border-border p-3 text-sm outline-none focus:border-primary"
							value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
						<div className="mt-4 flex justify-end gap-2">
							<button type="button" onClick={() => setModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
							<button type="submit" disabled={overDecrease} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">Confirm</button>
						</div>
					</form>
				</div>
			)}
		</AdminLayout>
	);
};

export default BalancePage;
