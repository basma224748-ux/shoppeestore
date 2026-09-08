import React, { useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import StatCard from '@/components/StatCard';
import { money, formatDate } from '@/lib/utils';
import { Users, UserCheck, WalletCards, Archive, ShoppingCart, Landmark, ArrowDownToLine, TrendingUp, RefreshCw } from 'lucide-react';

const DashboardPage = () => {
	const { user, isMainAdmin } = useAuth();
	const [data, setData] = useState(null);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);

	const load = async () => {
		setRefreshing(true);
		try {
			const [users, orders, withdrawals, repurchases, transactions, reports, deposits] = await Promise.all([
				pb.collection('users').getFullList({ sort: '-created' }),
				pb.collection('orders').getFullList({ sort: '-created' }),
				pb.collection('withdrawals').getFullList({ sort: '-created' }),
				pb.collection('repurchases').getFullList({ sort: '-created' }),
				pb.collection('transactions').getFullList({ sort: '-created', perPage: 20 }),
				isMainAdmin ? pb.send('/api/admin/reports', { params: { period: 'all' } }).catch(() => null) : null,
				pb.collection('deposits').getFullList({ sort: '-created' }).catch(() => []),
			]);

			const customers = users.filter((u) => !u.isAdmin);
			const admins = users.filter((u) => u.isAdmin && u.role !== 'MAIN_ADMIN');
			const activeCustomers = customers.filter((u) => u.active);
			const pendingW = withdrawals.filter((w) => w.status === 'pending');
			const pendingLogins = isMainAdmin ? await pb.collection('admin_login_requests').getFullList({ filter: 'status = "PENDING"' }).catch(() => []) : [];
			const pendingDeposits = deposits.filter((d) => d.status === 'pending');
			const now = new Date();
			const monthDeposits = deposits.filter((d) => d.status === 'approved' && new Date(d.created).getMonth() === now.getMonth() && new Date(d.created).getFullYear() === now.getFullYear());

			setData({
				customers, admins, activeCustomers, orders, withdrawals, repurchases, transactions,
				pendingWithdrawals: pendingW, pendingLogins,
				totalBalance: customers.reduce((s, c) => s + Number(c.balance || 0), 0),
				totalVault: customers.reduce((s, c) => s + Number(c.vault || 0), 0),
				totalPurchasesValue: orders.reduce((s, o) => s + Number(o.total || 0), 0),
				pendingDeposits,
				depositedThisMonth: monthDeposits.reduce((s, d) => s + Number(d.amount || 0), 0),
			});
		} catch (err) {
			console.error('Dashboard load error:', err);
		} finally {
			setLoading(false);
			setRefreshing(false);
		}
	};

	useEffect(() => {
		load();
		const subs = ['users','orders','withdrawals','repurchases','transactions','deposits'].map(col =>
			pb.collection(col).subscribe('*', () => load())
		);
		return () => subs.forEach(s => s.then?.(fn => fn()));
	}, []);

	if (loading) {
		return <AdminLayout><div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[...Array(8)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />)}</div></AdminLayout>;
	}

	if (!data) return <AdminLayout><p className="text-sm text-muted-foreground">Failed to load dashboard data.</p></AdminLayout>;

	return (
		<AdminLayout pendingCount={data.pendingLogins.length} pendingWithdrawals={data.pendingWithdrawals.length}>
			<div className="space-y-6">
				<div className="flex items-center justify-between">
					<div>
						<h1 className="text-2xl font-extrabold">Dashboard</h1>
						<p className="text-sm text-muted-foreground">Overview of your marketplace</p>
					</div>
					<button onClick={load} disabled={refreshing}
						className="flex items-center gap-2 rounded-xl border border-border bg-white px-4 py-2 text-sm font-medium hover:bg-secondary disabled:opacity-60">
						<RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
					</button>
				</div>

				<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
					<StatCard label="Total Customers" value={data.customers.length} icon={Users} />
					<StatCard label="Active Customers" value={data.activeCustomers.length} icon={UserCheck} />
					<StatCard label="Total Account Balance" value={money(data.totalBalance)} icon={WalletCards} />
					<StatCard label="Total Vault" value={money(data.totalVault)} icon={Archive} />
					<StatCard label="Total Purchases" value={data.orders.length} icon={ShoppingCart} trend={money(data.totalPurchasesValue) + ' revenue'} />
					<StatCard label="Total Repurchases" value={data.repurchases.length} icon={Archive} />
					<StatCard label="Pending Withdrawals" value={data.pendingWithdrawals.length} icon={Landmark} />
					<StatCard label="Pending Deposits" value={data.pendingDeposits.length} icon={ArrowDownToLine} />
					<StatCard label="Deposited This Month" value={money(data.depositedThisMonth)} icon={TrendingUp} />
					{isMainAdmin && <StatCard label="Total Admins" value={data.admins.length} icon={Users} />}
				</div>

				{/* Recent Transactions */}
				<div className="rounded-2xl border border-border bg-white p-4">
					<h3 className="mb-3 text-sm font-bold">Recent Transactions</h3>
					{data.transactions.length === 0 ? (
						<p className="py-6 text-center text-xs text-muted-foreground">No transactions yet.</p>
					) : (
						<div className="space-y-2">
							{data.transactions.slice(0, 10).map((tx) => (
								<div key={tx.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-xs">
									<div className="min-w-0 flex-1">
										<p className="font-semibold">{tx.type}</p>
										<p className="text-muted-foreground truncate">{tx.reason || '—'}</p>
									</div>
									<div className="text-right">
										<p className="font-bold text-primary">{money(tx.amount)}</p>
										<p className="text-muted-foreground">{formatDate(tx.created)}</p>
									</div>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Recent Customers */}
				<div className="rounded-2xl border border-border bg-white p-4">
					<h3 className="mb-3 text-sm font-bold">Recent Customers</h3>
					{data.customers.length === 0 ? (
						<p className="py-6 text-center text-xs text-muted-foreground">No customers yet.</p>
					) : (
						<div className="space-y-2">
							{data.customers.slice(0, 10).map((c) => (
								<div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-xs">
									<div className="min-w-0 flex-1">
										<p className="font-semibold">{c.username || c.email}</p>
										<p className="text-muted-foreground">{c.email}</p>
									</div>
									<div className="text-right">
										<p className="font-bold text-primary">{money(c.balance)}</p>
										<p className="text-muted-foreground">{formatDate(c.created)}</p>
									</div>
								</div>
							))}
						</div>
					)}
				</div>
			</div>
		</AdminLayout>
	);
};

export default DashboardPage;
