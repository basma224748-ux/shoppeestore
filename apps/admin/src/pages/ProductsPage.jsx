import React, { useCallback, useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { money, formatDate, slugify, resolveImage } from '@/lib/utils';
import { Image as ImageIcon, Package, Plus, ExternalLink, Copy, Check, Upload } from 'lucide-react';

const input = 'w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10';

const ProductsPage = () => {
	const [products, setProducts] = useState([]);
	const [categories, setCategories] = useState([]);
	const [loading, setLoading] = useState(true);
	const [form, setForm] = useState({ title: '', price: '', originalPrice: '', image: '', category: '', description: '', sku: '', variations: '' });
	const [createdLink, setCreatedLink] = useState('');
	const [copied, setCopied] = useState(false);
	const [editingProduct, setEditingProduct] = useState(null);
	const [editForm, setEditForm] = useState({});
	const [uploading, setUploading] = useState(false);
	const createFileInput = useRef(null);
	const editFileInput = useRef(null);

	// Envia a imagem escolhida ao PocketBase: o servidor guarda o arquivo no
	// registro e preenche o campo image com /api/files/products/...
	const uploadProductImage = async (productId, file, after) => {
		if (!file || !productId) return;
		setUploading(true);
		try {
			await pb.send('/api/admin/products/upload', { method: 'POST', body: { id: productId, file } });
			after?.();
			load();
		} catch (err) {
			console.error(err);
		} finally {
			setUploading(false);
			if (createFileInput.current) createFileInput.current.value = '';
			if (editFileInput.current) editFileInput.current.value = '';
		}
	};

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
		const subs = ['products', 'categories'].map((col) =>
			pb.collection(col).subscribe('*', () => load())
		);
		return () => subs.forEach((s) => s.then?.((fn) => fn()));
	}, [load]);

	const createProduct = async () => {
		try {
				const s = slugify(form.title);
			const created = await pb.collection('products').create({
				...form, price: Number(form.price), originalPrice: Number(form.originalPrice), active: true,
				variations: JSON.stringify(form.variations.split(',').map((v) => v.trim()).filter(Boolean)),
				slug: s, productUrl: `/product/${s}`,
			});
			const fullUrl = `${window.location.origin}${created.productUrl || `/product/${created.id}`}`;
			setCreatedLink(fullUrl);
			const file = createFileInput.current?.files?.[0];
			setForm({ title: '', price: '', originalPrice: '', image: '', category: '', description: '', sku: '', variations: '' });
			if (file) {
				await uploadProductImage(created.id, file);
			}
			load();
		} catch (err) {
			console.error(err);
		}
	};

	const updateProduct = async () => {
		try {
			await pb.collection('products').update(editingProduct.id, {
				...editForm, price: Number(editForm.price), originalPrice: Number(editForm.originalPrice),
				image: editForm.image ?? '',
				variations: JSON.stringify(editForm.variations.split(',').map((v) => v.trim()).filter(Boolean)),
			});
			const file = editFileInput.current?.files?.[0];
			setEditingProduct(null);
			if (file) {
				await uploadProductImage(editingProduct.id, file);
			} else {
				load();
			}
		} catch (err) {
			console.error(err);
		}
	};

	const toggleActive = async (product) => {
		try {
			await pb.collection('products').update(product.id, { active: !product.active });
			load();
		} catch { /* ignore */ }
	};

	const deleteProduct = async (product) => {
		if (!confirm('Delete this product?')) return;
		try {
			await pb.collection('products').delete(product.id);
			load();
		} catch { /* ignore */ }
	};

	const copyLink = (url) => {
		navigator.clipboard.writeText(url);
		setCopied(true);
		setTimeout(() => setCopied(false), 2000);
	};

	if (editingProduct) {
		return (
			<AdminLayout>
				<div className="mx-auto max-w-lg space-y-4">
					<button onClick={() => setEditingProduct(null)} className="text-sm font-semibold text-primary hover:underline">&larr; Back to Products</button>
					<h2 className="text-xl font-extrabold">Edit Product</h2>
					<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
						<input className={input} placeholder="Title" value={editForm.title || ''} onChange={(e) => setEditForm({ ...editForm, title: e.target.value })} />
						<textarea className={`${input} min-h-20`} placeholder="Description" value={editForm.description || ''} onChange={(e) => setEditForm({ ...editForm, description: e.target.value })} />
						<div className="space-y-1.5">
							<div className="flex items-center gap-2">
								<button type="button" onClick={() => editFileInput.current?.click()} disabled={uploading}
									className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold hover:bg-secondary disabled:opacity-60">
									<Upload className="h-3.5 w-3.5" /> {uploading ? 'Enviando…' : 'Enviar imagem do produto'}
								</button>
								{editForm.image && <img src={resolveImage(editForm.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />}
							</div>
							<input ref={editFileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" />
							<input className={input} placeholder="Image URL (opcional se enviou arquivo)" value={editForm.image || ''} onChange={(e) => setEditForm({ ...editForm, image: e.target.value })} />
						</div>
						<input className={input} placeholder="Variations (comma-separated, e.g. Preta, Marrom, Bege)" value={editForm.variations || ''} onChange={(e) => setEditForm({ ...editForm, variations: e.target.value })} />
						<div className="grid grid-cols-2 gap-3">
							<input className={input} type="number" placeholder="Price" value={editForm.price || ''} onChange={(e) => setEditForm({ ...editForm, price: e.target.value })} />
							<input className={input} type="number" placeholder="Original Price" value={editForm.originalPrice || ''} onChange={(e) => setEditForm({ ...editForm, originalPrice: e.target.value })} />
						</div>
						<input className={input} placeholder="Price Change Reason" value={editForm.priceChangeReason || ''} onChange={(e) => setEditForm({ ...editForm, priceChangeReason: e.target.value })} />
						<select className={input} value={editForm.category || ''} onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}>
							<option value="">No category</option>
							{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
						</select>
						<div className="flex gap-2">
							<button onClick={updateProduct} className="flex-1 rounded-xl brand-gradient py-2.5 text-sm font-bold text-white">Save Changes</button>
							<button onClick={() => setEditingProduct(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancel</button>
						</div>
					</div>
				</div>
			</AdminLayout>
		);
	}

	return (
		<AdminLayout>
			<div className="space-y-4">
				<h1 className="text-2xl font-extrabold">Products</h1>

				{/* Create Product */}
				<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
					<h3 className="flex items-center gap-2 text-sm font-bold"><Plus className="h-4 w-4" /> Create New Product</h3>
					<input className={input} placeholder="Product title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
					<textarea className={`${input} min-h-16`} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
					<div className="space-y-1.5">
						<div className="flex items-center gap-2">
							<button type="button" onClick={() => createFileInput.current?.click()} disabled={uploading}
								className="flex items-center gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold hover:bg-secondary disabled:opacity-60">
								<ImageIcon className="h-3.5 w-3.5" /> {uploading ? 'Enviando…' : 'Enviar imagem do produto'}
							</button>
							{form.image && <img src={resolveImage(form.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />}
						</div>
						<input ref={createFileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" />
						<input className={input} placeholder="Image URL (opcional se enviou arquivo)" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} />
					</div>
					<input className={input} placeholder="Variations (comma-separated, e.g. 15, 16, 17)" value={form.variations} onChange={(e) => setForm({ ...form, variations: e.target.value })} />
					<div className="grid grid-cols-2 gap-3">
						<input className={input} type="number" placeholder="Price" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
						<input className={input} type="number" placeholder="Original Price" value={form.originalPrice} onChange={(e) => setForm({ ...form, originalPrice: e.target.value })} />
					</div>
					<input className={input} placeholder="SKU (optional)" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
					<select className={input} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
						<option value="">No category</option>
						{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
					</select>
					<button onClick={createProduct} className="w-full rounded-xl brand-gradient py-2.5 text-sm font-bold text-white">Create Product</button>
				</div>

				{/* Created product link */}
				{createdLink && (
					<div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs">
						<p className="font-bold text-emerald-800">Product Created Successfully</p>
						<p className="break-all text-emerald-700">{createdLink}</p>
						<div className="flex gap-2">
							<button onClick={() => copyLink(createdLink)} className="flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100">
								{copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />} Copy Link
							</button>
							<button onClick={() => window.open(createdLink, '_blank')} className="flex items-center gap-1 rounded-lg border border-emerald-300 px-3 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100">
								<ExternalLink className="h-3 w-3" /> Open Product
							</button>
						</div>
					</div>
				)}

				{/* Product List */}
				<h3 className="text-sm font-bold">All Products ({products.length})</h3>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-white" />)}</div>
				) : products.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">No products yet.</p>
				) : (
					<div className="space-y-2">
						{products.map((p) => (
							<div key={p.id} className="flex items-center gap-3 rounded-xl border border-border bg-white p-3">
								{p.image && <img src={resolveImage(p.image)} alt={p.title} className="h-14 w-14 rounded-lg object-cover" />}
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-semibold">{p.title}</p>
									<p className="text-xs text-muted-foreground">{money(p.price)} {p.sku ? `· SKU: ${p.sku}` : ''}</p>
									<p className="text-[11px] text-muted-foreground">{p.productUrl || `/product/${p.id}`}</p>
								</div>
								<div className="flex shrink-0 gap-1">
									<button onClick={() => { setEditingProduct(p); setEditForm({ title: p.title, description: p.description, image: p.image, price: p.price, originalPrice: p.originalPrice, category: p.category || '', sku: p.sku || '', priceChangeReason: '', variations: (() => { try { return JSON.parse(p.variations || '[]').join(', '); } catch { return ''; } })() }); }}
										className="rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-secondary">Edit</button>
									<button onClick={() => toggleActive(p)}
										className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${p.active ? 'border-emerald-200 text-emerald-700' : 'border-red-200 text-red-700'}`}>
										{p.active ? 'Active' : 'Inactive'}
									</button>
									<button onClick={() => copyLink(`${window.location.origin}${p.productUrl || `/product/${p.id}`}`)}
										className="rounded-lg border border-border px-2 py-1 text-[11px] font-medium hover:bg-secondary">
										{copied ? 'Copied' : 'Link'}
									</button>
									<button onClick={() => deleteProduct(p)} className="rounded-lg border border-red-200 px-2 py-1 text-[11px] font-medium text-red-600 hover:bg-red-50">Delete</button>
								</div>
							</div>
						))}
					</div>
				)}
			</div>
		</AdminLayout>
	);
};

export default ProductsPage;
