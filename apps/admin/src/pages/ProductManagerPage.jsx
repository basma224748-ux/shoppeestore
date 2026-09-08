import React, { useCallback, useEffect, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate, resolveImage } from '@/lib/utils';
import { Search, ExternalLink, Copy, Check, ArrowUpDown, Eye, Edit, X } from 'lucide-react';

const ProductManagerPage = () => {
	const [products, setProducts] = useState([]);
	const [categories, setCategories] = useState([]);
	const [loading, setLoading] = useState(true);
	const [search, setSearch] = useState('');
	const [filterCategory, setFilterCategory] = useState('all');
	const [filterStatus, setFilterStatus] = useState('all');
	const [sortBy, setSortBy] = useState('newest');
	const [copied, setCopied] = useState(false);
	const [selectedProduct, setSelectedProduct] = useState(null);
	const [priceHistory, setPriceHistory] = useState([]);
	const [priceEdit, setPriceEdit] = useState(null);
	const [priceForm, setPriceForm] = useState({ price: '', reason: '' });

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const [p, c] = await Promise.all([
				pb.collection('products').getFullList({ sort: '-created' }),
				pb.collection('categories').getFullList(),
			]);
			setProducts(p);
			setCategories(c);
		} catch { /* ignore */ }
		setLoading(false);
	}, []);

	useEffect(() => {
		load();
		const subs = ['products', 'categories', 'price_history'].map((col) =>
			pb.collection(col).subscribe('*', () => load())
		);
		return () => subs.forEach((s) => s.then?.((fn) => fn()));
	}, [load]);

	const loadPriceHistory = async (productId) => {
		try {
			const history = await pb.collection('price_history').getFullList({
				filter: pb.filter('product = {:id}', { id: productId }),
				sort: '-created', expand: 'admin',
			});
			setPriceHistory(history);
		} catch { setPriceHistory([]); }
	};

	const updatePrice = async (productId) => {
		try {
			await pb.collection('products').update(productId, {
				price: Number(priceForm.price),
				priceChangeReason: priceForm.reason,
			});
			setPriceEdit(null);
			load();
		} catch (err) {
			console.error(err);
		}
	};

	const filtered = products.filter((p) => {
		const q = search.toLowerCase();
		if (q && ![p.title, p.id, p.sku, p.slug, p.productUrl, String(p.price), String(p.originalPrice)].some((v) => String(v || '').toLowerCase().includes(q))) return false;
		if (filterCategory !== 'all' && p.category !== filterCategory) return false;
		if (filterStatus === 'active' && !p.active) return false;
		if (filterStatus === 'inactive' && p.active) return false;
		return true;
	}).sort((a, b) => {
		if (sortBy === 'newest') return new Date(b.created) - new Date(a.created);
		if (sortBy === 'oldest') return new Date(a.created) - new Date(b.created);
		if (sortBy === 'lowest') return (a.price || 0) - (b.price || 0);
		if (sortBy === 'highest') return (b.price || 0) - (a.price || 0);
		return 0;
	});

	const copyLink = (url) => {
		navigator.clipboard.writeText(url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	if (selectedProduct) {
		return (
			<AdminLayout>
				<div className="space-y-4">
					<button onClick={() => setSelectedProduct(null)} className="text-sm font-semibold text-primary hover:underline">&larr; Back to Product Manager</button>
					<div className="rounded-2xl border border-border bg-white p-4">
						<div className="flex gap-4">
							{selectedProduct.image && <img src={resolveImage(selectedProduct.image)} alt={selectedProduct.title} className="h-24 w-24 rounded-xl object-cover" />}
							<div>
								<h2 className="text-lg font-extrabold">{selectedProduct.title}</h2>
								<p className="text-sm text-primary font-bold">{money(selectedProduct.price)}</p>
								{selectedProduct.sku && <p className="text-xs text-muted-foreground">SKU: {selectedProduct.sku}</p>}
								<p className="text-xs text-muted-foreground">{selectedProduct.productUrl || `/product/${selectedProduct.id}`}</p>
								<p className="text-xs text-muted-foreground">Created: {formatDate(selectedProduct.created)}</p>
							</div>
						</div>
						<div className="mt-4 flex gap-2">
							<button onClick={() => { setPriceEdit(selectedProduct); setPriceForm({ price: selectedProduct.price, reason: '' }); }}
								className="rounded-lg border border-border px-3 py-2 text-xs font-bold hover:bg-secondary">Edit Price</button>
							<button onClick={() => copyLink(`${window.location.origin}${selectedProduct.productUrl || `/product/${selectedProduct.id}`}`)}
								className="rounded-lg border border-border px-3 py-2 text-xs font-bold hover:bg-secondary">{copied ? 'Copied' : 'Copy Link'}</button>
							<button onClick={() => window.open(`${window.location.origin}${selectedProduct.productUrl || `/product/${selectedProduct.id}`}`, '_blank')}
								className="rounded-lg border border-border px-3 py-2 text-xs font-bold hover:bg-secondary">Open Product</button>
						</div>
					</div>
					{priceEdit && (
						<div className="rounded-2xl border border-primary bg-primary/5 p-4">
							<h3 className="text-sm font-bold">Edit Price</h3>
							<div className="mt-2 flex gap-3">
								<input type="number" step="0.01" value={priceForm.price} onChange={(e) => setPriceForm({ ...priceForm, price: e.target.value })}
									className="w-40 rounded-xl border border-border px-3 py-2 text-sm outline-none focus:border-primary" />
								<input value={priceForm.reason} onChange={(e) => setPriceForm({ ...priceForm, reason: e.target.value })}
									className="flex-1 rounded-xl border border-border px-3 py-2 text-sm outline-none focus:border-primary" placeholder="Reason (optional)" />
								<button onClick={() => updatePrice(selectedProduct.id)} className="rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white">Save</button>
								<button onClick={() => setPriceEdit(null)} className="rounded-xl border border-border px-3 py-2 text-sm font-bold">Cancel</button>
							</div>
						</div>
					)}
					<div className="rounded-2xl border border-border bg-white p-4">
						<h3 className="text-sm font-bold">Price History</h3>
						{priceHistory.length === 0 ? (
							<p className="py-6 text-center text-xs text-muted-foreground">No price changes recorded.</p>
						) : (
							<div className="mt-2 space-y-2">
								{priceHistory.map((h) => (
									<div key={h.id} className="flex items-center justify-between rounded-xl border border-border p-3 text-xs">
										<div>
											<p className="font-semibold">{money(h.previousPrice)} → {money(h.newPrice)}</p>
											<p className="text-muted-foreground">{h.reason || 'No reason'} · {h.expand?.admin?.username || 'Admin'}</p>
										</div>
										<p className="text-muted-foreground">{formatDate(h.created)}</p>
									</div>
								))}
							</div>
						)}
					</div>
				</div>
			</AdminLayout>
		);
	}

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Product Manager</h1>

				{/* Search & Filters */}
				<div className="flex flex-col gap-3 sm:flex-row">
					<div className="relative flex-1">
						<Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
						<input value={search} onChange={(e) => setSearch(e.target.value)}
							className="w-full rounded-xl border border-border bg-white pl-10 pr-4 py-2.5 text-sm outline-none focus:border-primary"
							placeholder="Search by name, ID, SKU, category, price, link..." />
					</div>
					<select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}
						className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary">
						<option value="all">All Categories</option>
						{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
					</select>
					<select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}
						className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary">
						<option value="all">All Status</option>
						<option value="active">Active</option>
						<option value="inactive">Inactive</option>
					</select>
					<select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
						className="rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary">
						<option value="newest">Newest</option>
						<option value="oldest">Oldest</option>
						<option value="lowest">Lowest Price</option>
						<option value="highest">Highest Price</option>
					</select>
				</div>

				{/* Product Table/Cards */}
				{loading ? (
					<div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
				) : filtered.length === 0 ? (
					<p className="py-16 text-center text-sm text-muted-foreground">No products match your search.</p>
				) : (
					<div className="space-y-2">
						{/* Desktop table header */}
						<div className="hidden rounded-xl bg-secondary px-4 py-2 text-xs font-bold text-muted-foreground lg:grid lg:grid-cols-12 lg:gap-2">
							<div className="col-span-4">Product</div>
							<div className="col-span-1">Price</div>
							<div className="col-span-1">Category</div>
							<div className="col-span-1">Status</div>
							<div className="col-span-2">Product Link</div>
							<div className="col-span-1">Created</div>
							<div className="col-span-2 text-right">Actions</div>
						</div>
						{filtered.map((p) => {
							const cat = categories.find((c) => c.id === p.category);
							const productUrl = `${window.location.origin}${p.productUrl || `/product/${p.id}`}`;
							return (
								<div key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3 text-sm lg:grid lg:grid-cols-12 lg:gap-2">
									<div className="flex min-w-0 items-center gap-3 lg:col-span-4">
										{p.image && <img src={resolveImage(p.image)} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />}
										<div className="min-w-0">
											<p className="truncate font-semibold">{p.title}</p>
											<p className="text-[11px] text-muted-foreground">{p.id}</p>
										</div>
									</div>
									<p className="font-bold text-primary lg:col-span-1">{money(p.price)}</p>
									<p className="text-xs text-muted-foreground lg:col-span-1">{cat?.name || '—'}</p>
									<span className={`inline-block w-fit rounded-full px-2 py-0.5 text-[11px] font-bold lg:col-span-1 ${p.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
										{p.active ? 'Active' : 'Inactive'}
									</span>
									<p className="truncate text-[11px] text-muted-foreground lg:col-span-2">{p.productUrl || `/product/${p.id}`}</p>
									<p className="text-[11px] text-muted-foreground lg:col-span-1">{formatDate(p.created)}</p>
									<div className="flex shrink-0 gap-1 lg:col-span-2 lg:justify-end">
										<button onClick={() => setSelectedProduct(p)} className="rounded-lg border border-border px-2 py-1 text-[11px] hover:bg-secondary" title="View"><Eye className="h-3.5 w-3.5" /></button>
										<button onClick={() => { setPriceEdit(p); setPriceForm({ price: p.price, reason: '' }); setSelectedProduct(p); loadPriceHistory(p.id); }}
											className="rounded-lg border border-border px-2 py-1 text-[11px] hover:bg-secondary" title="Edit Price"><Edit className="h-3.5 w-3.5" /></button>
										<button onClick={() => copyLink(productUrl)} className="rounded-lg border border-border px-2 py-1 text-[11px] hover:bg-secondary" title="Copy Link">
											{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
										</button>
										<button onClick={() => window.open(productUrl, '_blank')} className="rounded-lg border border-border px-2 py-1 text-[11px] hover:bg-secondary" title="Open"><ExternalLink className="h-3.5 w-3.5" /></button>
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default ProductManagerPage;
