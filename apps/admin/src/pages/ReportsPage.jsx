import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate, downloadCsv } from '@/lib/utils';
import { BarChart3, Download } from 'lucide-react';

const ReportsPage = () => {
	const { isMainAdmin } = useAuth();
	const [reports, setReports] = useState(null);
	const [loading, setLoading] = useState(true);
	const [period, setPeriod] = useState('all');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const data = await pb.send('/api/admin/reports', { params: { period } });
			setReports(data);
		} catch { setReports(null); }
		setLoading(false);
	}, [period]);

	useEffect(() => { load(); }, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const exportReport = () => {
		if (!reports) return;
		downloadCsv('report_summary.csv', [{
			totalCustomers: reports.summary.totalCustomers,
			activeCustomers: reports.summary.activeCustomers,
			totalAdmins: reports.summary.totalAdmins,
			totalPurchases: reports.summary.totalPurchases,
			totalPurchasesValue: reports.summary.totalPurchasesValue,
			totalWithdrawalsValue: reports.summary.totalWithdrawalsValue,
			pendingWithdrawals: reports.summary.pendingWithdrawals,
			totalRepurchases: reports.summary.totalRepurchases,
			totalRepurchasesValue: reports.summary.totalRepurchasesValue,
			totalBalance: reports.summary.totalBalance,
			totalVault: reports.summary.totalVault,
		}]);
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div className="flex items-center justify-between">
					<h1 className="text-2xl font-extrabold">Reports</h1>
					<div className="flex gap-2">
						<select value={period} onChange={(e) => setPeriod(e.target.value)}
							className="rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold outline-none">
							<option value="all">All Time</option>
							<option value="today">Today</option>
							<option value="yesterday">Yesterday</option>
							<option value="7days">Last 7 Days</option>
							<option value="30days">Last 30 Days</option>
						</select>
						<button onClick={exportReport} className="flex items-center gap-1 rounded-xl border border-border bg-white px-3 py-2 text-xs font-bold hover:bg-secondary">
							<Download className="h-3.5 w-3.5" /> Export
						</button>
					</div>
				</div>

				{loading ? (
					<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[...Array(8)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />)}</div>
				) : reports ? (
					<>
						<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
							{[
								['Total Customers', reports.summary.totalCustomers],
								['Active Customers', reports.summary.activeCustomers],
								['Total Purchases', `${reports.summary.totalPurchases} (${money(reports.summary.totalPurchasesValue)})`],
								['Total Withdrawals', money(reports.summary.totalWithdrawalsValue)],
								['Pending Withdrawals', reports.summary.pendingWithdrawals],
								['Total Repurchases', `${reports.summary.totalRepurchases} (${money(reports.summary.totalRepurchasesValue)})`],
								['Total Balance', money(reports.summary.totalBalance)],
								['Total Vault', money(reports.summary.totalVault)],
							].map(([label, value]) => (
								<div key={label} className="rounded-2xl border border-border bg-white p-4">
									<p className="text-xs text-muted-foreground">{label}</p>
									<p className="mt-1 text-xl font-extrabold text-primary">{value}</p>
								</div>
							))}
						</div>

						{Object.keys(reports.customersPerAdmin || {}).length > 0 && (
							<div className="rounded-2xl border border-border bg-white p-4">
								<h3 className="mb-3 text-sm font-bold">Customers per Admin</h3>
								<div className="space-y-2">
									{Object.entries(reports.customersPerAdmin).map(([id, data]) => (
										<div key={id} className="flex items-center justify-between rounded-xl border border-border p-3 text-xs">
											<p className="font-semibold">{data.name}</p>
											<p className="font-bold text-primary">{data.count} customers</p>
										</div>
									))}
								</div>
							</div>
						)}
					</>
				) : (
					<p className="py-16 text-center text-sm text-muted-foreground">Failed to load reports.</p>
				)}
			</div>
		</AdminLayout>
	);
};

export default ReportsPage;
