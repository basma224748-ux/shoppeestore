import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate } from '@/lib/utils';
import { Search, X, Eye, WalletCards, Ticket, RefreshCw, ToggleLeft, ToggleRight, KeyRound } from 'lucide-react';

const ClientsPage = () => {
	const [users, setUsers] = useState([]);
	const [search, setSearch] = useState('');
	const [loading, setLoading] = useState(true);
	const [balanceModal, setBalanceModal] = useState(null);
	const [balanceForm, setBalanceForm] = useState({ amount: '', reason: '' });
	const [balanceError, setBalanceError] = useState('');
	const [selectedClient, setSelectedClient] = useState(null);
	const [clientHistory, setClientHistory] = useState({ transactions: [], orders: [], withdrawals: [], repurchases: [] });
	const [historyTab, setHistoryTab] = useState('transactions');
	const [passwordModal, setPasswordModal] = useState(null);
	const [loginPwdForm, setLoginPwdForm] = useState({ password: '', confirm: '' });
	const [payPwdForm, setPayPwdForm] = useState({ password: '', confirm: '' });
	const [pwdBusy, setPwdBusy] = useState('');
	const [pwdError, setPwdError] = useState('');
	const [pwdSuccess, setPwdSuccess] = useState('');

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
		const unsub1 = pb.collection('users').subscribe('*', () => load());
		const unsub2 = pb.collection('transactions').subscribe('*', () => { if (selectedClient) loadClientHistory(selectedClient); });
		return () => { unsub1.then?.(fn => fn()); unsub2.then?.(fn => fn()); };
	}, [load, selectedClient]);

	const loadClientHistory = async (userId) => {
		setSelectedClient(userId);
		setHistoryTab('transactions');
		try {
			const [transactions, orders, withdrawals, repurchases] = await Promise.all([
				pb.collection('transactions').getFullList({ filter: pb.filter('owner = {:id}', { id: userId }), sort: '-created' }),
				pb.collection('orders').getFullList({ filter: pb.filter('owner = {:id}', { id: userId }), sort: '-created' }),
				pb.collection('withdrawals').getFullList({ filter: pb.filter('owner = {:id}', { id: userId }), sort: '-created' }),
				pb.collection('repurchases').getFullList({ filter: pb.filter('owner = {:id}', { id: userId }), sort: '-created' }),
			]);
			setClientHistory({ transactions, orders, withdrawals, repurchases });
		} catch { /* ignore */ }
	};

	const submitValueChange = async (e) => {
		e.preventDefault();
		if (!balanceModal) return;
		const raw = Number(balanceForm.amount);
		if (!Number.isFinite(raw) || raw === 0) return;
		// Accept typed negatives as positive magnitude; sign comes from intent.
		const amt = Math.abs(raw);
		const current = balanceModal.field === 'balance' ? Number(balanceModal.user.balance || 0) : Number(balanceModal.user.points || 0);
		const next = current - amt;
		if (next < 0) {
			setBalanceError(balanceModal.field === 'balance'
				? `Amount exceeds current balance (${money(current)})`
				: `Amount exceeds current points (${current})`);
			return;
		}
		try {
			await pb.send(`/api/admin/${balanceModal.field}`, {
				method: 'POST',
				body: { userId: balanceModal.user.id, change: -amt, reason: balanceForm.reason.trim() || (balanceModal.field === 'balance' ? 'Balance adjusted by admin' : 'Points adjusted by admin') },
			});
			setBalanceModal(null);
			setBalanceError('');
			load();
		} catch (err) {
			setBalanceError(err?.message || 'Failed to update');
		}
	};

    const filtered = users.filter((u) => {
		const q = search.toLowerCase();
		if (!q) return true;
		return [u.username, u.email, u.id, u.inviteCode].some((v) => String(v || '').toLowerCase().includes(q));
	});

	const toggleUserWithdrawals = async (user) => {
		try {
			const res = await pb.send('/api/admin/toggle-user-withdrawals', {
				method: 'POST',
				body: { userId: user.id },
			});
			setUsers((prev) => prev.map((u) => u.id === user.id ? { ...u, withdrawalsEnabled: res.withdrawalsEnabled } : u));
		} catch (err) {
			console.error(err);
		}
	};

	const openPasswordModal = (user) => {
		setPasswordModal(user);
		setLoginPwdForm({ password: '', confirm: '' });
		setPayPwdForm({ password: '', confirm: '' });
		setPwdError('');
		setPwdSuccess('');
	};

	const changeLoginPassword = async (e) => {
		e.preventDefault();
		if (!passwordModal) return;
		setPwdError('');
		setPwdSuccess('');
		if (loginPwdForm.password.length < 8) { setPwdError('Login password must be at least 8 characters.'); return; }
		if (loginPwdForm.password !== loginPwdForm.confirm) { setPwdError('Login passwords do not match.'); return; }
		setPwdBusy('login');
		try {
			await pb.send('/api/admin/change-user-password', {
				method: 'POST',
				body: { userId: passwordModal.id, newPassword: loginPwdForm.password },
			});
			setLoginPwdForm({ password: '', confirm: '' });
			setPwdSuccess('Login password changed successfully.');
		} catch (err) {
			setPwdError(err?.response?.message || err?.message || 'Failed to change login password');
		} finally {
			setPwdBusy('');
		}
	};

	const changeWithdrawalPassword = async (e) => {
		e.preventDefault();
		if (!passwordModal) return;
		setPwdError('');
		setPwdSuccess('');
		if (!payPwdForm.password) { setPwdError('Withdrawal password is required.'); return; }
		if (payPwdForm.password !== payPwdForm.confirm) { setPwdError('Withdrawal passwords do not match.'); return; }
		setPwdBusy('pay');
		try {
			await pb.send('/api/admin/change-user-pay-password', {
				method: 'POST',
				body: { userId: passwordModal.id, newPayPassword: payPwdForm.password },
			});
			setPayPwdForm({ password: '', confirm: '' });
			setPwdSuccess('Withdrawal password changed successfully.');
		} catch (err) {
			setPwdError(err?.response?.message || err?.message || 'Failed to change withdrawal password');
		} finally {
			setPwdBusy('');
		}
	};

	const passwordModalEl = passwordModal && (
		<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
			<div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-border bg-white p-5 shadow-xl">
				<div className="flex items-start justify-between">
					<div>
						<p className="text-xs font-bold uppercase tracking-wider text-primary">Password Management</p>
						<p className="mt-1 text-sm font-bold">{passwordModal.username || passwordModal.email}</p>
						<p className="text-xs text-muted-foreground">{passwordModal.email}</p>
					</div>
					<button type="button" onClick={() => setPasswordModal(null)}><X className="h-5 w-5 text-muted-foreground" /></button>
				</div>
				{pwdError && <p className="mt-3 rounded-lg bg-red-50 p-2 text-xs font-bold text-red-600">{pwdError}</p>}
				{pwdSuccess && <p className="mt-3 rounded-lg bg-emerald-50 p-2 text-xs font-bold text-emerald-700">{pwdSuccess}</p>}
				<form onSubmit={changeLoginPassword} className="mt-4 space-y-2 border-t border-border pt-4">
					<h3 className="text-sm font-bold">Change Login Password</h3>
					<input required type="password" minLength={8} placeholder="New login password (min 8 chars)" autoComplete="new-password"
						value={loginPwdForm.password} onChange={(e) => setLoginPwdForm({ ...loginPwdForm, password: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					<input required type="password" placeholder="Confirm new login password" autoComplete="new-password"
						value={loginPwdForm.confirm} onChange={(e) => setLoginPwdForm({ ...loginPwdForm, confirm: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					<button type="submit" disabled={pwdBusy === 'login'}
						className="w-full rounded-xl brand-gradient py-2.5 text-sm font-bold text-white disabled:opacity-60">
						{pwdBusy === 'login' ? 'Saving...' : 'Update Login Password'}
					</button>
				</form>
				<form onSubmit={changeWithdrawalPassword} className="mt-4 space-y-2 border-t border-border pt-4">
					<h3 className="text-sm font-bold">Change Withdrawal Password</h3>
					<input required type="password" placeholder="New withdrawal password" autoComplete="new-password"
						value={payPwdForm.password} onChange={(e) => setPayPwdForm({ ...payPwdForm, password: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					<input required type="password" placeholder="Confirm new withdrawal password" autoComplete="new-password"
						value={payPwdForm.confirm} onChange={(e) => setPayPwdForm({ ...payPwdForm, confirm: e.target.value })}
						className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
					<button type="submit" disabled={pwdBusy === 'pay'}
						className="w-full rounded-xl bg-primary py-2.5 text-sm font-bold text-white disabled:opacity-60">
						{pwdBusy === 'pay' ? 'Saving...' : 'Update Withdrawal Password'}
					</button>
				</form>
			</div>
		</div>
	);

	if (selectedClient) {
		const client = users.find((u) => u.id === selectedClient);
		return (
			<AdminLayout>
				<div className="space-y-4">
					<button onClick={() => setSelectedClient(null)} className="text-sm font-semibold text-primary hover:underline">&larr; Back to Clients</button>
					<div className="rounded-2xl border border-border bg-white p-4">
						<h2 className="text-lg font-extrabold">{client?.username || client?.email}</h2>
						<p className="text-xs text-muted-foreground">{client?.email}</p>
						<div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
							<div className="rounded-xl bg-primary/10 p-3 text-center"><p className="text-xs text-muted-foreground">Balance</p><p className="text-lg font-extrabold text-primary">{money(client?.balance)}</p></div>
							<div className="rounded-xl bg-primary/10 p-3 text-center"><p className="text-xs text-muted-foreground">Vault</p><p className="text-lg font-extrabold text-primary">{money(client?.vault)}</p></div>
							<div className="rounded-xl bg-primary/10 p-3 text-center"><p className="text-xs text-muted-foreground">Points</p><p className="text-lg font-extrabold text-primary">{client?.points || 0}</p></div>
							<div className="rounded-xl bg-primary/10 p-3 text-center"><p className="text-xs text-muted-foreground">Purchases</p><p className="text-lg font-extrabold text-primary">{clientHistory.orders.length}</p></div>
						</div>
						<div className="mt-3 flex flex-wrap gap-2">
							<button onClick={() => setBalanceModal({ user: client, field: 'balance' })} className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white">Adjust Balance</button>
							<button onClick={() => setBalanceModal({ user: client, field: 'points' })} className="rounded-xl border border-border px-4 py-2 text-xs font-bold hover:bg-secondary">Adjust Points</button>
							<button onClick={() => openPasswordModal(client)} className="flex items-center gap-1 rounded-xl border border-border px-4 py-2 text-xs font-bold hover:bg-secondary"><KeyRound className="h-3.5 w-3.5" /> Passwords</button>
						</div>
					</div>
					<div className="flex gap-1 overflow-x-auto rounded-xl border border-border bg-white p-1">
						{['transactions', 'orders', 'withdrawals', 'repurchases'].map((tab) => (
							<button key={tab} onClick={() => setHistoryTab(tab)}
								className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold capitalize ${historyTab === tab ? 'bg-primary text-white' : 'text-muted-foreground hover:bg-secondary'}`}>
								{tab}
							</button>
						))}
					</div>
					<div className="rounded-2xl border border-border bg-white p-3">
						{historyTab === 'transactions' && clientHistory.transactions.map((tx) => (
							<div key={tx.id} className="flex items-center justify-between border-b border-border p-2 text-xs last:border-0">
								<div><p className="font-semibold">{tx.type}</p><p className="text-muted-foreground">{tx.reason || '—'}</p></div>
								<div className="text-right"><p className="font-bold text-primary">{money(tx.amount)}</p><p className="text-muted-foreground">{formatDate(tx.created)}</p></div>
							</div>
						))}
						{historyTab === 'orders' && clientHistory.orders.map((o) => (
							<div key={o.id} className="flex items-center justify-between border-b border-border p-2 text-xs last:border-0">
								<div><p className="font-semibold">{o.titleSnapshot}</p><p className="text-muted-foreground">{o.status}</p></div>
								<div className="text-right"><p className="font-bold text-primary">{money(o.total)}</p><p className="text-muted-foreground">{formatDate(o.created)}</p></div>
							</div>
						))}
						{historyTab === 'withdrawals' && clientHistory.withdrawals.map((w) => (
							<div key={w.id} className="flex items-center justify-between border-b border-border p-2 text-xs last:border-0">
								<div><p className="font-semibold">{money(w.amount)}</p><p className="text-muted-foreground">{w.status}{w.rejectionReason ? ` — ${w.rejectionReason}` : ''}</p></div>
								<p className="text-muted-foreground">{formatDate(w.created)}</p>
							</div>
						))}
						{historyTab === 'repurchases' && clientHistory.repurchases.map((r) => (
							<div key={r.id} className="flex items-center justify-between border-b border-border p-2 text-xs last:border-0">
								<div><p className="font-semibold">{money(r.amount)}</p><p className="text-muted-foreground">{r.status} — {r.reason}</p></div>
								<p className="text-muted-foreground">{formatDate(r.created)}</p>
							</div>
						))}
						{clientHistory[historyTab].length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">No records.</p>}
					</div>
				</div>
				{passwordModalEl}
				{balanceModal && (
					<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
						<form onSubmit={submitValueChange} className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
							<div className="flex items-start justify-between">
								<div>
									<p className="text-xs font-bold uppercase tracking-wider text-primary">{balanceModal.field === 'balance' ? 'Decrease Balance' : 'Decrease Points'}</p>
									<p className="mt-1 text-xs text-muted-foreground">Current: {balanceModal.field === 'balance' ? money(balanceModal.user.balance) : `${balanceModal.user.points} pts`}</p>
								</div>
								<button type="button" onClick={() => { setBalanceModal(null); setBalanceError(''); }}><X className="h-5 w-5 text-muted-foreground" /></button>
							</div>
							<label className="mt-4 block text-xs font-bold text-muted-foreground">Amount to remove (decrease)</label>
							<input autoFocus required type="number" step="0.01" min="0"
								title="Type the amount to remove — the customer's total will go down by this much"
								className="mt-2 w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary"
								value={balanceForm.amount} onChange={(e) => { setBalanceForm({ ...balanceForm, amount: e.target.value }); setBalanceError(''); }} />
							<p className="mt-2 text-xs text-muted-foreground">
								New value: <span className="font-bold text-foreground">{balanceModal.field === 'balance' ? money(Math.max(0, Number(balanceModal.user.balance || 0) - Math.abs(Number(balanceForm.amount || 0)))) : `${Math.max(0, Number(balanceModal.user.points || 0) - Math.abs(Number(balanceForm.amount || 0)))} pts`}</span>
							</p>
							{balanceError && <p className="mt-2 text-xs font-bold text-red-500">{balanceError}</p>}
							<label className="mt-3 block text-xs font-bold text-muted-foreground">Reason</label>
							<textarea className="mt-2 min-h-20 w-full rounded-xl border border-border p-3 text-sm outline-none focus:border-primary" value={balanceForm.reason} onChange={(e) => setBalanceForm({ ...balanceForm, reason: e.target.value })} />
							<div className="mt-4 flex justify-end gap-2">
								<button type="button" onClick={() => setBalanceModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
								<button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Confirm</button>
							</div>
						</form>
					</div>
				)}
			</AdminLayout>
		);
	}

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Clients</h1>
				<div className="flex items-center gap-3">
					<div className="relative flex-1">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<input value={search} onChange={(e) => setSearch(e.target.value)}
							className="w-full rounded-xl border border-border bg-white pl-10 pr-4 py-2.5 text-sm outline-none focus:border-primary"
							placeholder="Search by name, email, ID, invite code..." />
					</div>
					<button onClick={load} className="rounded-xl border border-border bg-white px-3 py-2.5 hover:bg-secondary"><RefreshCw className="h-4 w-4" /></button>
				</div>
				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No clients found.</p>
				) : (
					<div className="space-y-2">
						{filtered.map((u) => (
							<div key={u.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3 text-sm">
								<div className="min-w-0 flex-1">
									<p className="font-semibold truncate">{u.username || u.email}</p>
									<p className="text-xs text-muted-foreground">{u.email}</p>
									<div className="mt-1 flex flex-wrap gap-2 text-[11px]">
										<span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">{money(u.balance)}</span>
										<span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">{money(u.vault)} vault</span>
										<span className="rounded-full bg-primary/10 px-2 py-0.5 font-medium text-primary">{u.points || 0} pts</span>
									</div>
								</div>
								<div className="flex shrink-0 gap-1">
									<button onClick={() => toggleUserWithdrawals(u)}
										className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${u.withdrawalsEnabled !== false ? 'border-emerald-200 text-emerald-700' : 'border-red-200 text-red-700'}`}
										title={u.withdrawalsEnabled !== false ? 'Withdrawals ON — click to disable' : 'Withdrawals OFF — click to enable'}>
										{u.withdrawalsEnabled !== false ? <ToggleRight className="h-3.5 w-3.5" /> : <ToggleLeft className="h-3.5 w-3.5" />}
										{u.withdrawalsEnabled !== false ? 'Withdrawable' : 'No Withdrawal'}
									</button>
									<button onClick={() => loadClientHistory(u.id)} className="rounded-lg border border-border p-2 hover:bg-secondary" title="View"><Eye className="h-4 w-4" /></button>
									<button onClick={() => setBalanceModal({ user: u, field: 'balance' })} className="rounded-lg border border-border p-2 hover:bg-secondary" title="Balance"><WalletCards className="h-4 w-4" /></button>
									<button onClick={() => setBalanceModal({ user: u, field: 'points' })} className="rounded-lg border border-border p-2 hover:bg-secondary" title="Points"><Ticket className="h-4 w-4" /></button>
									<button onClick={() => openPasswordModal(u)} className="rounded-lg border border-border p-2 hover:bg-secondary" title="Passwords"><KeyRound className="h-4 w-4" /></button>
								</div>
							</div>
						))}
					</div>
				)}
			{passwordModalEl}
			</div>
		</AdminLayout>
	);
};

export default ClientsPage;
