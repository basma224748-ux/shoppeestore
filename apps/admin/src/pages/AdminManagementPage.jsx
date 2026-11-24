import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { X, Key, MessageSquare } from 'lucide-react';

const AdminManagementPage = () => {
	const { isMainAdmin } = useAuth();
	const [admins, setAdmins] = useState([]);
	const [invitations, setInvitations] = useState([]);
	const [loading, setLoading] = useState(true);
	const [form, setForm] = useState({ username: '', email: '', password: '', telegram: '', customerCareLink: '' });
	const [createdCode, setCreatedCode] = useState('');
	const [resetModal, setResetModal] = useState(null);
	const [newPassword, setNewPassword] = useState('');
	const [telegramModal, setTelegramModal] = useState(null);
	const [telegramForm, setTelegramForm] = useState({ telegram: '', customerCareLink: '' });
	const [linkError, setLinkError] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [u, inv] = await Promise.all([
				pb.collection('users').getFullList({ sort: '-created' }),
				pb.collection('invitations').getFullList({ sort: '-created' }),
			]);
			setAdmins(u.filter((u) => u.isAdmin));
			setInvitations(inv);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const subs = ['users', 'invitations'].map((col) =>
			pb.collection(col).subscribe('*', () => load())
		);
		return () => subs.forEach((s) => s.then?.((fn) => fn()));
	}, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const createAdmin = async () => {
		try {
			const result = await pb.send('/api/admin/manage', {
				method: 'POST', body: { action: 'create', ...form },
			});
			setCreatedCode(result.code);
			setForm({ username: '', email: '', password: '', telegram: '', customerCareLink: '' });
			load();
		} catch (err) {
			console.error(err);
		}
	};

	const toggleActive = async (admin) => {
		try {
			await pb.send('/api/admin/manage', {
				method: 'POST', body: { action: 'setActive', adminId: admin.id, active: !admin.active },
			});
			load();
		} catch { /* ignore */ }
	};

	const resetPassword = async () => {
		if (!resetModal || newPassword.length < 8) return;
		try {
			await pb.send('/api/admin/manage', {
				method: 'POST', body: { action: 'resetPassword', adminId: resetModal.id, password: newPassword },
			});
			setResetModal(null);
			setNewPassword('');
		} catch (err) {
			console.error(err);
		}
	};

	const updateTelegram = async () => {
		if (!telegramModal) return;
		setLinkError('');
		try {
			await pb.send('/api/admin/manage', {
				method: 'POST', body: { action: 'updateTelegram', adminId: telegramModal.id, telegram: telegramForm.telegram, customerCareLink: telegramForm.customerCareLink },
			});
			setTelegramModal(null);
			load();
		} catch (err) {
			setLinkError(err?.response?.message || err?.message || 'Failed to save links');
		}
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Admin Management</h1>

				{/* Create Admin Form */}
				<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
					<h3 className="text-sm font-bold">Create New Admin</h3>
					<div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
						<input placeholder="Name" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<input type="password" minLength={8} placeholder="Password (min 8 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<input placeholder="Telegram link" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<input placeholder="Customer Care Telegram link" value={form.customerCareLink} onChange={(e) => setForm({ ...form, customerCareLink: e.target.value })}
							className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary sm:col-span-2" />
					</div>
					<button onClick={createAdmin} className="w-full rounded-xl brand-gradient py-2.5 text-sm font-bold text-white">Create Admin</button>
				</div>

				{createdCode && (
					<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
						<p className="font-bold text-emerald-800">Admin Created Successfully</p>
						<p className="mt-1 text-emerald-700">Invitation Code: <span className="font-bold">{createdCode}</span></p>
						<button onClick={() => setCreatedCode('')} className="mt-2 text-emerald-700 underline">Dismiss</button>
					</div>
				)}

				{/* Admin List */}
				<h3 className="text-sm font-bold">All Admins ({admins.length})</h3>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
				) : admins.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">No admins found.</p>
				) : (
					<div className="space-y-2">
						{admins.map((admin) => {
							const inv = invitations.find((i) => i.adminId === admin.id);
							return (
								<div key={admin.id} className="rounded-xl border border-border bg-white p-3 text-xs">
									<div className="flex items-center justify-between">
										<div>
											<p className="font-semibold">{admin.username || admin.email}</p>
											<p className="text-muted-foreground">{admin.email} · {admin.role}</p>
											<p className="text-primary">Code: {inv?.code || '—'}</p>
											{admin.customerCareLink && <p className="text-muted-foreground">Care: {admin.customerCareLink}</p>}
										</div>
										<div className="flex shrink-0 gap-1">
											<button onClick={() => toggleActive(admin)}
												className={`rounded-lg border px-2 py-1 font-bold ${admin.active ? 'border-emerald-200 text-emerald-700' : 'border-red-200 text-red-700'}`}>
												{admin.active ? 'Active' : 'Inactive'}
											</button>
											<button onClick={() => { setResetModal(admin); setNewPassword(''); }}
												className="rounded-lg border border-border px-2 py-1 hover:bg-secondary" title="Reset Password"><Key className="h-3.5 w-3.5" /></button>
											<button onClick={() => { setTelegramModal(admin); setLinkError(''); setTelegramForm({ telegram: admin.telegram || '', customerCareLink: admin.customerCareLink || '' }); }}
												className="rounded-lg border border-border px-2 py-1 hover:bg-secondary" title="Update Links"><MessageSquare className="h-3.5 w-3.5" /></button>
										</div>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>

			{/* Reset Password Modal */}
			{resetModal && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<div className="flex items-start justify-between">
							<p className="text-sm font-bold">Reset Password — {resetModal.username}</p>
							<button onClick={() => setResetModal(null)}><X className="h-5 w-5" /></button>
						</div>
						<input type="password" minLength={8} placeholder="New password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
							className="mt-4 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<div className="mt-4 flex justify-end gap-2">
							<button onClick={() => setResetModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
							<button onClick={resetPassword} disabled={newPassword.length < 8} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">Reset</button>
						</div>
					</div>
				</div>
			)}

			{/* Update Telegram Modal */}
			{telegramModal && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<div className="flex items-start justify-between">
							<p className="text-sm font-bold">Update Links — {telegramModal.username}</p>
							<button onClick={() => setTelegramModal(null)}><X className="h-5 w-5" /></button>
						</div>
						<label className="mt-4 block text-xs font-bold text-muted-foreground">Telegram Link</label>
						<input value={telegramForm.telegram} onChange={(e) => setTelegramForm({ ...telegramForm, telegram: e.target.value })}
							className="mt-2 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<label className="mt-3 block text-xs font-bold text-muted-foreground">Customer Care Telegram Link</label>
						<input value={telegramForm.customerCareLink} onChange={(e) => setTelegramForm({ ...telegramForm, customerCareLink: e.target.value })}
							className="mt-2 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
						{linkError && <p className="mt-3 text-xs font-medium text-destructive">{linkError}</p>}
						<div className="mt-4 flex justify-end gap-2">
							<button onClick={() => setTelegramModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
							<button onClick={updateTelegram} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Save</button>
						</div>
					</div>
				</div>
			)}
		</AdminLayout>
	);
};

export default AdminManagementPage;
