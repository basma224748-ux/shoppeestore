import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';
import { RefreshCw, WalletCards, Archive, ShoppingCart, Send, Ticket, MessageSquare, ChevronRight } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';

const DashboardPage = () => {
	const { user } = useAuth();
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [data, setData] = useState({
		transactions: [],
		orders: [],
		withdrawals: [],
		repurchases: [],
		customerCare: null,
	});

	const load = async () => {
		setRefreshing(true);
		try {
			await pb.collection('users').authRefresh();
			const [transactions, orders, withdrawals, repurchases] = await Promise.all([
				pb.collection('transactions').getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created', perPage: 10 }),
				pb.collection('orders').getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' }),
				pb.collection('withdrawals').getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' }),
				pb.collection('repurchases').getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' }),
			]);
			let customerCare = null;
			try {
				customerCare = await pb.send(`/api/customer-care?customerId=${user.id}`);
			} catch { /* ignore */ }
			setData({ transactions, orders, withdrawals, repurchases, customerCare });
		} catch {
			toast({ title: 'Failed to refresh data', variant: 'destructive' });
		} finally {
			setRefreshing(false);
			setLoading(false);
		}
	};

	useEffect(() => { load(); }, []);

	const pendingWithdrawals = data.withdrawals.filter((w) => w.status === 'pending').length;

	return (
		<AppShell title="Dashboard">
			<Helmet>
				<title>Dashboard — Shopee Marketplace</title>
				<meta name="description" content="View your account balance, wallet, vault, points, and recent activity." />
			</Helmet>
			<div className="space-y-3 p-3">
				{/* Header card */}
				<div className="rounded-2xl brand-gradient p-4 text-white">
					<div className="flex items-start justify-between">
						<div>
							<p className="text-sm opacity-90">Welcome back, {user?.username || 'Customer'}</p>
							<p className="mt-1 text-3xl font-extrabold">{money(user?.balance)}</p>
							<p className="text-xs opacity-80">Account Balance</p>
						</div>
						<button onClick={load} disabled={refreshing}
							className="rounded-full bg-white/20 p-2.5 disabled:opacity-60">
							<RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
						</button>
					</div>
				</div>

				{/* Stats grid */}
				<div className="grid grid-cols-3 gap-2">
					{[
						[WalletCards, 'Wallet', money(user?.balance)],
						[Archive, 'Vault', money(user?.vault)],
						[Ticket, 'Points', `${user?.points || 0}`],
					].map(([Icon, label, value]) => (
						<div key={label} className="rounded-xl bg-white border border-border p-3 text-center">
							<Icon className="mx-auto h-5 w-5 text-primary" />
							<p className="mt-1 text-[11px] text-muted-foreground">{label}</p>
							<p className="text-sm font-extrabold text-primary">{value}</p>
						</div>
					))}
				</div>

				{/* Quick stats */}
				<div className="grid grid-cols-2 gap-2">
					<div className="rounded-xl bg-white border border-border p-3">
						<div className="flex items-center justify-between">
							<span className="text-xs text-muted-foreground">Purchases</span>
							<ShoppingCart className="h-4 w-4 text-primary" />
						</div>
						<p className="mt-1 text-lg font-extrabold">{data.orders.length}</p>
					</div>
					<div className="rounded-xl bg-white border border-border p-3">
						<div className="flex items-center justify-between">
							<span className="text-xs text-muted-foreground">Pending Withdrawals</span>
							<Send className="h-4 w-4 text-primary" />
						</div>
						<p className="mt-1 text-lg font-extrabold">{pendingWithdrawals}</p>
					</div>
				</div>

				{/* Navigation */}
				<div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white text-sm">
					{[
						['/purchases', ShoppingCart, 'My Purchases'],
						['/repurchases', Archive, 'My Repurchases'],
						['/withdrawals', Send, 'Withdrawals'],
						['/transaction-history', WalletCards, 'Transaction History'],
						['/customer-care', MessageSquare, 'Customer Care'],
					].map(([to, Icon, label]) => (
						<Link key={to} to={to} className="flex items-center justify-between p-3.5">
							<div className="flex items-center gap-3">
								<Icon className="h-4 w-4 text-primary" />
								<span>{label}</span>
							</div>
							<ChevronRight className="h-4 w-4 text-muted-foreground" />
						</Link>
					))}
				</div>

				{/* Recent Transactions */}
				<div className="rounded-2xl border border-border bg-white p-3">
					<p className="mb-2 text-sm font-semibold">Recent Transactions</p>
					{data.transactions.length === 0 ? (
						<p className="py-4 text-center text-xs text-muted-foreground">No transactions yet.</p>
					) : (
						<div className="space-y-2">
							{data.transactions.slice(0, 5).map((tx) => (
								<div key={tx.id} className="flex items-center justify-between text-xs">
									<div className="min-w-0 flex-1">
										<p className="truncate font-medium">{tx.type}</p>
										<p className="text-muted-foreground truncate">{tx.reason || '—'}</p>
									</div>
									<span className="ml-2 font-bold text-primary">{money(tx.amount)}</span>
								</div>
							))}
						</div>
					)}
				</div>

				{/* Customer Care */}
				{data.customerCare?.available && (
					<div className="rounded-2xl border border-border bg-white p-3">
						<p className="mb-2 text-sm font-semibold">Customer Care</p>
						<a href={data.customerCare.link} target="_blank" rel="noopener noreferrer"
							className="flex items-center gap-2 rounded-xl bg-primary/10 p-3 text-sm font-semibold text-primary">
							<MessageSquare className="h-4 w-4" /> Contact on Telegram
						</a>
					</div>
				)}
			</div>
		</AppShell>
	);
};

export default DashboardPage;
