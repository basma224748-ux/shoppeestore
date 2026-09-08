import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { Settings } from 'lucide-react';

const SettingsPage = () => {
	const { isMainAdmin } = useAuth();
	const [settings, setSettings] = useState(null);
	const [loading, setLoading] = useState(true);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const s = await pb.send('/api/admin/settings');
			setSettings(s);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => { load(); }, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const save = async () => {
		if (!settings) return;
		setSaving(true);
		setMessage('');
		try {
			await pb.send('/api/admin/settings', { method: 'POST', body: settings });
			setMessage('Settings saved successfully.');
		} catch (err) {
			setMessage('Failed to save settings.');
		}
		setSaving(false);
	};

	const update = (key, value) => setSettings((s) => ({ ...s, [key]: value }));

	if (loading) {
		return <AdminLayout><div className="h-64 animate-pulse rounded-2xl bg-white" /></AdminLayout>;
	}

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">System Settings</h1>
				{settings && (
					<div className="space-y-4">
						{/* Withdrawals */}
						<div className="rounded-2xl border border-border bg-white p-4">
							<h3 className="text-sm font-bold">Withdrawals</h3>
							<div className="mt-3 space-y-3">
								<label className="flex items-center justify-between">
									<span className="text-sm">Withdrawals Enabled</span>
									<button onClick={() => update('withdrawalsEnabled', !settings.withdrawalsEnabled)}
										className={`relative h-6 w-11 rounded-full transition ${settings.withdrawalsEnabled ? 'bg-primary' : 'bg-gray-300'}`}>
										<span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${settings.withdrawalsEnabled ? 'left-5.5' : 'left-0.5'}`}
											style={{ left: settings.withdrawalsEnabled ? '22px' : '2px' }} />
									</button>
								</label>
								<div className="grid grid-cols-2 gap-3">
									<div>
										<label className="text-xs font-bold text-muted-foreground">Minimum Withdrawal</label>
										<input type="number" value={settings.minimumWithdrawal || 0} onChange={(e) => update('minimumWithdrawal', Number(e.target.value))}
											className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
									</div>
									<div>
										<label className="text-xs font-bold text-muted-foreground">Maximum Withdrawal</label>
										<input type="number" value={settings.maximumWithdrawal || 0} onChange={(e) => update('maximumWithdrawal', Number(e.target.value))}
											className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
									</div>
								</div>
							</div>
						</div>

						{/* Deposits */}
						<div className="rounded-2xl border border-border bg-white p-4">
							<h3 className="text-sm font-bold">Deposits</h3>
							<div className="mt-3 space-y-3">
								<label className="flex items-center justify-between">
									<span className="text-sm">PIX Auto-Confirm <span className="text-xs text-muted-foreground">(webhook credits deposits automatically)</span></span>
									<button onClick={() => update('pixAutoConfirm', !settings.pixAutoConfirm)}
										className={`relative h-6 w-11 rounded-full transition ${settings.pixAutoConfirm ? 'bg-primary' : 'bg-gray-300'}`}>
										<span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition ${settings.pixAutoConfirm ? 'left-5.5' : 'left-0.5'}`}
											style={{ left: settings.pixAutoConfirm ? '22px' : '2px' }} />
									</button>
								</label>
								<div>
									<label className="text-xs font-bold text-muted-foreground">Store PIX Key (shown to customers on the deposit form)</label>
									<input value={settings.depositPixKey || ''} onChange={(e) => update('depositPixKey', e.target.value)}
										placeholder="e.g. CPF, e-mail or phone — create it in your bank app (PIX area)"
										className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
								</div>                            </div>
                        </div>

                        {/* Points */}
                        <div className="rounded-2xl border border-border bg-white p-4">
                            <h3 className="text-sm font-bold">Points</h3>
                            <div className="mt-3 space-y-3">
                                <div>
                                    <label className="text-xs font-bold text-muted-foreground">Points per R$1 redeemed to balance</label>
                                    <input type="number" value={settings.pointsPerReais || 1} onChange={(e) => update('pointsPerReais', Number(e.target.value))}
                                        className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-muted-foreground">Reais spent per 1 point earned (purchase)</label>
                                    <input type="number" value={settings.purchasePointsStep || 10} onChange={(e) => update('purchasePointsStep', Number(e.target.value))}
                                        className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
                                </div>
                                <div>
                                    <label className="text-xs font-bold text-muted-foreground">Points per referred signup (referral bonus)</label>
                                    <input type="number" value={settings.referralBonusPoints || 20} onChange={(e) => update('referralBonusPoints', Number(e.target.value))}
                                        className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
                                </div>
                            </div>
                        </div>

                        {/* General */}
                        <div className="rounded-2xl border border-border bg-white p-4">
                            <h3 className="text-sm font-bold">General</h3>
							<div className="mt-3 space-y-3">
								<div>
									<label className="text-xs font-bold text-muted-foreground">Default Points (new customers)</label>
									<input type="number" value={settings.defaultPoints || 10} onChange={(e) => update('defaultPoints', Number(e.target.value))}
										className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
								</div>
								<label className="flex items-center justify-between">
									<span className="text-sm">Registration Enabled</span>
									<button onClick={() => update('registrationEnabled', !settings.registrationEnabled)}
										className={`relative h-6 w-11 rounded-full transition ${settings.registrationEnabled ? 'bg-primary' : 'bg-gray-300'}`}>
										<span className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition"
											style={{ left: settings.registrationEnabled ? '22px' : '2px' }} />
									</button>
								</label>
								<label className="flex items-center justify-between">
									<span className="text-sm">Maintenance Mode</span>
									<button onClick={() => update('maintenanceMode', !settings.maintenanceMode)}
										className={`relative h-6 w-11 rounded-full transition ${settings.maintenanceMode ? 'bg-red-500' : 'bg-gray-300'}`}>
										<span className="absolute top-0.5 h-5 w-5 rounded-full bg-white transition"
											style={{ left: settings.maintenanceMode ? '22px' : '2px' }} />
									</button>
								</label>
								<div>
									<label className="text-xs font-bold text-muted-foreground">Support Link</label>
									<input value={settings.supportLink || ''} onChange={(e) => update('supportLink', e.target.value)}
										className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
								</div>
								<div>
									<label className="text-xs font-bold text-muted-foreground">Customer Care Message</label>
									<textarea value={settings.customerCareMessage || ''} onChange={(e) => update('customerCareMessage', e.target.value)}
										className="mt-1 min-h-20 w-full rounded-xl border border-border p-3 text-sm outline-none focus:border-primary" />
								</div>
							</div>
						</div>

						{message && <p className={`text-sm font-medium ${message.includes('success') ? 'text-emerald-600' : 'text-destructive'}`}>{message}</p>}
						<button onClick={save} disabled={saving}
							className="w-full rounded-xl brand-gradient py-3 text-sm font-bold text-white disabled:opacity-60">
							{saving ? 'Saving...' : 'Save Settings'}
						</button>
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default SettingsPage;
