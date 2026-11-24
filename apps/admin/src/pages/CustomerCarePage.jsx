import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';

const CustomerCarePage = () => {
	const { isMainAdmin } = useAuth();
	const [admins, setAdmins] = useState([]);
	const [loading, setLoading] = useState(true);
	const [editModal, setEditModal] = useState(null);
	const [link, setLink] = useState('');
	const [error, setError] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('users').getFullList({ sort: '-created' });
			setAdmins(list.filter((u) => u.isAdmin));
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => { load(); }, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const save = async () => {
		if (!editModal) return;
		setError('');
		try {
			await pb.send('/api/admin/manage', {
				method: 'POST', body: { action: 'updateTelegram', adminId: editModal.id, telegram: editModal.telegram || '', customerCareLink: link },
			});
			setEditModal(null);
			load();
		} catch (err) {
			setError(err?.response?.message || err?.message || 'Failed to save link');
		}
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Customer Care Management</h1>
				<p className="text-sm text-muted-foreground">Set Telegram customer care links for each admin. Customers will see their assigned admin's link.</p>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
				) : (
					<div className="space-y-2">
						{admins.map((admin) => (
							<div key={admin.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3">
								<div className="min-w-0 flex-1">
									<p className="text-sm font-semibold">{admin.username || admin.email}</p>
									<p className="text-xs text-muted-foreground">Care Link: {admin.customerCareLink || admin.telegram || 'Not set'}</p>
								</div>
								<button onClick={() => { setEditModal(admin); setError(''); setLink(admin.customerCareLink || admin.telegram || ''); }}
									className="rounded-lg border border-border px-3 py-1.5 text-xs font-bold hover:bg-secondary">Edit</button>
							</div>
						))}
					</div>
				)}
			</div>
			{editModal && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<p className="text-sm font-bold">Customer Care Link — {editModal.username}</p>
						<label className="mt-4 block text-xs font-bold text-muted-foreground">Telegram Link</label>
						<input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://t.me/..."
							className="mt-2 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none focus:border-primary" />
						{error && <p className="mt-3 text-xs font-medium text-destructive">{error}</p>}
						<div className="mt-4 flex justify-end gap-2">
							<button onClick={() => setEditModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
							<button onClick={save} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Save</button>
						</div>
					</div>
				</div>
			)}
		</AdminLayout>
	);
};

export default CustomerCarePage;
