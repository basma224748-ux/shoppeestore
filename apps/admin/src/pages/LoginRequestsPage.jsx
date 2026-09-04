import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/AdminLayout';
import { formatDate } from '@/lib/utils';
import { ShieldCheck, X } from 'lucide-react';

const statusTone = (s) => s === 'APPROVED' ? 'bg-emerald-50 text-emerald-700' : s === 'REJECTED' ? 'bg-red-50 text-red-700' : s === 'PENDING' ? 'bg-orange-50 text-orange-700' : 'bg-gray-50 text-gray-700';

const LoginRequestsPage = () => {
	const { isMainAdmin } = useAuth();
	const [requests, setRequests] = useState([]);
	const [loading, setLoading] = useState(true);
	const [codeModal, setCodeModal] = useState(null);

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const list = await pb.collection('admin_login_requests').getFullList({ sort: '-created', expand: 'admin' });
			setRequests(list);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const unsub = pb.collection('admin_login_requests').subscribe('*', () => load());
		return () => unsub.then?.((fn) => fn());
	}, [load]);

	if (!isMainAdmin) {
		return <AdminLayout><p className="py-16 text-center text-sm text-muted-foreground">Access denied. Main Admin only.</p></AdminLayout>;
	}

	const approve = async (request) => {
		try {
			const result = await pb.send('/api/admin/login/approve', {
				method: 'POST', body: { requestId: request.requestId, approve: true },
			});
			setCodeModal({ ...request, code: result.code });
			load();
		} catch (err) {
			console.error(err);
		}
	};

	const reject = async (request) => {
		try {
			await pb.send('/api/admin/login/approve', {
				method: 'POST', body: { requestId: request.requestId, approve: false },
			});
			load();
		} catch (err) {
			console.error(err);
		}
	};

	return (
		<AdminLayout pendingCount={requests.filter((r) => r.status === 'PENDING').length}>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Admin Login Requests</h1>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-white" />)}</div>
				) : requests.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No login requests.</p>
				) : (
					<div className="space-y-2">
						{requests.map((r) => (
							<div key={r.id} className="rounded-xl border border-border bg-white p-4 text-sm">
								<div className="flex items-center justify-between">
									<div>
										<p className="font-bold">{r.expand?.admin?.username || r.admin}</p>
										<p className="text-xs text-muted-foreground">{r.expand?.admin?.email}</p>
										<p className="text-xs text-muted-foreground">ID: {r.requestId}</p>
										<p className="text-xs text-muted-foreground">Device: {r.device || '—'}</p>
										<p className="text-xs text-muted-foreground">Expires: {r.expiresAt ? formatDate(r.expiresAt) : '—'}</p>
									</div>
									<div className="text-right">
										<span className={`inline-block rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(r.status)}`}>{r.status}</span>
										<p className="mt-1 text-xs text-muted-foreground">{formatDate(r.created)}</p>
									</div>
								</div>
								{r.status === 'PENDING' && (
									<div className="mt-3 flex gap-2">
										<button onClick={() => approve(r)}
											className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-600">Approve & Generate Code</button>
										<button onClick={() => reject(r)}
											className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600">Reject</button>
									</div>
								)}
							</div>
						))}
					</div>
				)}
			</div>

			{codeModal && (
				<div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
					<div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
						<div className="flex items-start justify-between">
							<p className="text-sm font-bold">2FA Code Generated</p>
							<button onClick={() => setCodeModal(null)}><X className="h-5 w-5" /></button>
						</div>
						<p className="mt-2 text-xs text-muted-foreground">Admin: {codeModal.expand?.admin?.username}</p>
						<div className="mt-4 rounded-xl bg-muted p-4 text-center">
							<p className="text-xs font-bold text-muted-foreground">Access Code</p>
							<p className="mt-2 text-2xl font-mono font-extrabold tracking-widest text-primary">{codeModal.code}</p>
							<p className="mt-2 text-[11px] text-muted-foreground">This code expires in 5 minutes and is single-use.</p>
						</div>
						<button onClick={() => { navigator.clipboard.writeText(codeModal.code); }}
							className="mt-4 w-full rounded-xl border border-border py-2.5 text-sm font-bold hover:bg-secondary">Copy Code</button>
					</div>
				</div>
			)}
		</AdminLayout>
	);
};

export default LoginRequestsPage;
