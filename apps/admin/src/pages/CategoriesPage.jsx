import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { FolderTree, Plus, Trash2 } from 'lucide-react';

const CategoriesPage = () => {
	const [items, setItems] = useState([]);
	const [productCounts, setProductCounts] = useState({});
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [name, setName] = useState('');

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [cats, products] = await Promise.all([
				pb.send('/api/admin/categories'),
				pb.collection('products').getFullList(),
			]);
			setItems(cats.items || []);
			const counts = {};
			products.forEach((p) => {
				if (p.category) counts[p.category] = (counts[p.category] || 0) + 1;
			});
			setProductCounts(counts);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => { load(); }, [load]);

	const create = async () => {
		if (!name.trim()) return;
		setBusy(true);
		try {
			await pb.send('/api/admin/categories', { method: 'POST', body: { name: name.trim() } });
			setName('');
			load();
		} catch (err) {
			console.error(err);
		} finally { setBusy(false); }
	};

	const remove = async (id) => {
		try {
			await pb.send('/api/admin/categories/delete', { method: 'POST', body: { id } });
			load();
		} catch (err) {
			console.error(err);
		}
	};

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div>
					<h1 className="text-2xl font-extrabold">Categories</h1>
					<p className="text-sm text-muted-foreground">Organize products by category</p>
				</div>

				{/* Create Form */}
				<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
					<h3 className="text-sm font-bold">Create New Category</h3>
					<div className="flex gap-2">
						<input placeholder="Category name" value={name}
							onChange={(e) => setName(e.target.value)}
							onKeyDown={(e) => { if (e.key === 'Enter') create(); }}
							className="w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary" />
						<button onClick={create} disabled={busy || !name.trim()}
							className="flex shrink-0 items-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
							<Plus className="h-4 w-4" /> Add
						</button>
					</div>
				</div>

				{/* List */}
				<h3 className="text-sm font-bold">All Categories ({items.length})</h3>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
				) : items.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">No categories found.</p>
				) : (
					<div className="grid gap-2 sm:grid-cols-2">
						{items.map((cat) => (
							<div key={cat.id} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-white p-3 text-sm">
								<div className="flex min-w-0 items-center gap-3">
									<span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
										<FolderTree className="h-4 w-4" />
									</span>
									<div className="min-w-0">
										<p className="truncate font-semibold">{cat.name}</p>
										<p className="text-xs text-muted-foreground">{productCounts[cat.id] || 0} products</p>
									</div>
								</div>
								<button onClick={() => remove(cat.id)} title="Delete category"
									className="shrink-0 rounded-lg border border-red-200 px-2 py-1 text-red-600 hover:bg-red-50">
									<Trash2 className="h-3.5 w-3.5" />
								</button>
							</div>
						))}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default CategoriesPage;