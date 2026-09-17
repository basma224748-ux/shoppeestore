import React, { useCallback, useEffect, useRef, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import AdminLayout from '@/components/AdminLayout';
import { resolveImage } from '@/lib/utils';
import { ChevronDown, ChevronUp, Eye, EyeOff, Images, Image as ImageIcon, Plus, RotateCcw, Save, Trash2, Upload } from 'lucide-react';

const DEFAULTS = [
	{ offer: '90%', title: 'Compre inteligente, viva melhor', subtitle: 'Ofertas incríveis · Alta qualidade · Envio global' },
	{ offer: '70%', title: 'Ofertas do dia com preço de atacado', subtitle: 'Milhares de produtos novos todos os dias' },
	{ offer: '50%', title: 'Frete grátis em itens selecionados', subtitle: 'Entrega rápida para todo o Brasil' },
];

const toDraft = (item) => ({
	offer: item.offer || '',
	title: item.title || '',
	subtitle: item.subtitle || '',
	imageDesktop: item.imageDesktop || '',
	imageMobile: item.imageMobile || '',
	active: item.active !== false,
});

// Miniatura clicável: clica para escolher um arquivo; o upload vai direto ao
// PocketBase e o servidor preenche a URL. Mostra preview quando já há imagem.
const ArtThumb = ({ src, label, busy, onPick, inputRef }) => (
	<div className="flex items-center gap-2">
		<button
			type="button"
			onClick={() => inputRef?.current?.click()}
			disabled={busy}
			title={`${label} — escolher arquivo`}
			className="relative h-12 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-secondary transition hover:border-primary disabled:opacity-60"
		>
			{src
				? <img src={resolveImage(src)} alt={label} className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
				: <span className="grid h-full w-full place-items-center text-muted-foreground/50"><ImageIcon className="h-4 w-4" /></span>}
			<span className="absolute bottom-0 right-0 rounded-tl-md bg-black/60 p-0.5 text-white">
				{busy ? <span className="block h-3 w-3 animate-spin rounded-full border border-white border-t-transparent" /> : <Upload className="h-3 w-3" />}
			</span>
		</button>
		<input
			ref={inputRef}
			type="file"
			accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
			className="hidden"
			onChange={(e) => { onPick(e.target.files?.[0]); }}
		/>
		<span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
	</div>
);

const BannersPage = () => {
	const [items, setItems] = useState([]);
	const [drafts, setDrafts] = useState({});
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [notice, setNotice] = useState('');
	const [uploading, setUploading] = useState({});
	const [form, setForm] = useState({ offer: '', title: '', subtitle: '', imageDesktop: '', imageMobile: '' });
	const desktopInputs = useRef({});
	const mobileInputs = useRef({});

	const load = useCallback(async () => {
		setLoading(true);
		try {
			const res = await pb.send('/api/admin/banners');
			const list = res.items || [];
			setItems(list);
			const next = {};
			list.forEach((b) => { next[b.id] = toDraft(b); });
			setDrafts(next);
		} catch (err) {
			setNotice(err?.message || 'Could not load banners');
		}
		setLoading(false);
	}, []);

	useEffect(() => { load(); }, [load]);

	const flash = (msg) => {
		setNotice(msg);
		window.setTimeout(() => setNotice(''), 2500);
	};

	const patch = (id, changes) => setDrafts((d) => ({ ...d, [id]: { ...d[id], ...changes } }));

	const isDirty = (id) => {
		const item = items.find((b) => b.id === id);
		const draft = drafts[id];
		if (!item || !draft) return false;
		const original = toDraft(item);
		return JSON.stringify(original) !== JSON.stringify(draft);
	};

	const create = async () => {
		if (!form.offer.trim() || !form.title.trim()) {
			flash('Offer % and headline are required');
			return;
		}
		setBusy(true);
		try {
			await pb.send('/api/admin/banners', { method: 'POST', body: { ...form, active: true } });
			setForm({ offer: '', title: '', subtitle: '', imageDesktop: '', imageMobile: '' });
			await load();
			flash('Slide added');
		} catch (err) {
			flash(err?.message || 'Could not add slide');
		} finally { setBusy(false); }
	};

	const save = async (id) => {
		const draft = drafts[id];
		if (!draft) return;
		setBusy(true);
		try {
			await pb.send('/api/admin/banners/update', { method: 'POST', body: { id, ...draft } });
			await load();
			flash('Slide saved');
		} catch (err) {
			flash(err?.message || 'Could not save slide');
		} finally { setBusy(false); }
	};

	const toggleActive = async (id) => {
		const draft = drafts[id];
		if (!draft) return;
		const next = !draft.active;
		patch(id, { active: next });
		try {
			await pb.send('/api/admin/banners/update', { method: 'POST', body: { id, active: next } });
			await load();
		} catch (err) {
			patch(id, { active: !next });
			flash(err?.message || 'Could not update slide');
		}
	};

	const move = async (id, delta) => {
		const index = items.findIndex((b) => b.id === id);
		const target = index + delta;
		if (index < 0 || target < 0 || target >= items.length) return;
		const a = items[index];
		const b = items[target];
		setBusy(true);
		try {
			await pb.send('/api/admin/banners/update', { method: 'POST', body: { id: a.id, sortOrder: target + 1 } });
			await pb.send('/api/admin/banners/update', { method: 'POST', body: { id: b.id, sortOrder: index + 1 } });
			await load();
		} catch (err) {
			flash(err?.message || 'Could not reorder slides');
		} finally { setBusy(false); }
	};

	const remove = async (id) => {
		setBusy(true);
		try {
			await pb.send('/api/admin/banners/delete', { method: 'POST', body: { id } });
			await load();
			flash('Slide deleted');
		} catch (err) {
			flash(err?.message || 'Could not delete slide');
		} finally { setBusy(false); }
	};

	// Envia o arquivo escolhido ao PocketBase; o servidor guarda o arquivo e
	// preenche o campo de URL correspondente com /api/files/hero_banners/...
	const uploadFile = async (id, slot, file) => {
		if (!file) return;
		setUploading((u) => ({ ...u, [id + slot]: true }));
		try {
			await pb.send('/api/admin/banners/upload', { method: 'POST', body: { id, slot, file } });
			await load();
			flash(slot === 'desktop' ? 'Desktop image uploaded' : 'Mobile image uploaded');
		} catch (err) {
			flash(err?.message || 'Upload failed');
		} finally {
			setUploading((u) => ({ ...u, [id + slot]: false }));
			if (slot === 'desktop' && desktopInputs.current[id]) desktopInputs.current[id].value = '';
			if (slot === 'mobile' && mobileInputs.current[id]) mobileInputs.current[id].value = '';
		}
	};

	const restoreDefaults = async () => {
		setBusy(true);
		try {
			for (const slide of DEFAULTS) {
				await pb.send('/api/admin/banners', { method: 'POST', body: { ...slide, active: true } });
			}
			await load();
			flash('Default slides restored');
		} catch (err) {
			flash(err?.message || 'Could not restore defaults');
		} finally { setBusy(false); }
	};

	const inputClass = 'w-full rounded-xl border border-border bg-white px-3 py-2.5 text-sm outline-none focus:border-primary';

	return (
		<AdminLayout>
			<div className="space-y-4">
				<div className="flex flex-wrap items-end justify-between gap-3">
					<div>
						<h1 className="text-2xl font-extrabold">Hero Banners</h1>
						<p className="text-sm text-muted-foreground">
							These slides drive the storefront carousel (offer %, headline, subtitle).
						</p>
					</div>
					<div className="flex items-center gap-2">
						<button onClick={restoreDefaults} disabled={busy}
							className="flex items-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-semibold text-muted-foreground hover:bg-secondary disabled:opacity-60">
							<RotateCcw className="h-4 w-4" /> Restore defaults
						</button>
					</div>
				</div>

				{notice && (
					<p className="rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm font-medium text-primary">{notice}</p>
				)}

				{/* Create */}
				<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
					<h3 className="text-sm font-bold">Add a slide</h3>
					<div className="grid gap-2 sm:grid-cols-[7rem_1fr_1fr_auto]">
						<input value={form.offer} onChange={(e) => setForm({ ...form, offer: e.target.value })}
							placeholder="90" className={inputClass} />
						<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
							placeholder="Headline (ex: Compre inteligente, viva melhor)" className={inputClass} />
						<input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
							placeholder="Subtitle (opcional)" className={inputClass}
							onKeyDown={(e) => { if (e.key === 'Enter') create(); }} />
					</div>
					<div className="grid gap-2 sm:grid-cols-2">
						<input value={form.imageDesktop} onChange={(e) => setForm({ ...form, imageDesktop: e.target.value })}
							placeholder="Desktop image URL (1920×500) — opcional" className={inputClass} />
						<input value={form.imageMobile} onChange={(e) => setForm({ ...form, imageMobile: e.target.value })}
							placeholder="Mobile image URL (1080×600) — opcional" className={inputClass} />
						<button onClick={create} disabled={busy || !form.offer.trim() || !form.title.trim()}
							className="flex shrink-0 items-center justify-center gap-2 rounded-xl brand-gradient px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
							<Plus className="h-4 w-4" /> Add
						</button>
					</div>
					<p className="text-xs text-muted-foreground">Offer accepts <span className="font-semibold">90</span> or <span className="font-semibold">90%</span> — stored as 90%.</p>
				</div>

				{/* List */}
				<h3 className="text-sm font-bold">Slides ({items.length})</h3>
				{loading ? (
					<div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white" />)}</div>
				) : items.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">
						No slides yet — the storefront is showing its built-in defaults. Add one above or restore the defaults.
					</p>
				) : (
					<div className="space-y-2">
						{items.map((b, index) => {
							const draft = drafts[b.id] || toDraft(b);
							const dirty = isDirty(b.id);
							return (
								<div key={b.id} className="space-y-3 rounded-2xl border border-border bg-white p-4">
									<div className="flex flex-wrap items-center gap-3">
										<span className="grid h-12 w-20 shrink-0 place-items-center rounded-xl brand-gradient text-lg font-black text-white">
											{draft.offer || '—'}
										</span>
						<div className="min-w-0 flex-1">
							<p className="truncate text-sm font-semibold">{draft.title || 'Untitled slide'}</p>
							<p className="truncate text-xs text-muted-foreground">{draft.subtitle || 'No subtitle'}</p>											<div className="mt-1.5 flex flex-wrap items-center gap-3">
												<ArtThumb
													src={draft.imageDesktop}
													label="Desktop 1920×500"
													busy={uploading[b.id + 'desktop']}
													inputRef={(el) => { desktopInputs.current[b.id] = el; }}
													onPick={(f) => uploadFile(b.id, 'desktop', f)}
												/>
												<ArtThumb
													src={draft.imageMobile}
													label="Mobile 1080×600"
													busy={uploading[b.id + 'mobile']}
													inputRef={(el) => { mobileInputs.current[b.id] = el; }}
													onPick={(f) => uploadFile(b.id, 'mobile', f)}
												/>
											</div>
						</div>
										<span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${draft.active ? 'bg-emerald-50 text-emerald-700' : 'bg-secondary text-muted-foreground'}`}>
											{draft.active ? 'Live' : 'Paused'}
										</span>
										<div className="flex items-center gap-1">
											<button onClick={() => move(b.id, -1)} disabled={busy || index === 0} title="Move up"
												className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-secondary disabled:opacity-40">
												<ChevronUp className="h-3.5 w-3.5" />
											</button>
											<button onClick={() => move(b.id, 1)} disabled={busy || index === items.length - 1} title="Move down"
												className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-secondary disabled:opacity-40">
												<ChevronDown className="h-3.5 w-3.5" />
											</button>
											<button onClick={() => toggleActive(b.id)} disabled={busy} title={draft.active ? 'Pause slide' : 'Publish slide'}
												className="rounded-lg border border-border p-1.5 text-muted-foreground hover:bg-secondary disabled:opacity-40">
												{draft.active ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
											</button>
											<button onClick={() => remove(b.id)} disabled={busy} title="Delete slide"
												className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40">
												<Trash2 className="h-3.5 w-3.5" />
											</button>
										</div>
									</div>

									<div className="grid gap-2 sm:grid-cols-[7rem_1fr_1fr]">
										<input value={draft.offer} onChange={(e) => patch(b.id, { offer: e.target.value })} placeholder="90" className={inputClass} />
										<input value={draft.title} onChange={(e) => patch(b.id, { title: e.target.value })} placeholder="Headline" className={inputClass} />
										<input value={draft.subtitle} onChange={(e) => patch(b.id, { subtitle: e.target.value })} placeholder="Subtitle" className={inputClass} />
									</div>
									<div className="grid gap-2 sm:grid-cols-2">
										<label className="block">
											<span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Desktop image URL (ou use o upload acima)</span>
											<input value={draft.imageDesktop} onChange={(e) => patch(b.id, { imageDesktop: e.target.value })} placeholder="https://… or /banner-desktop.svg" className={inputClass} />
										</label>
										<label className="block">
											<span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Mobile image URL (ou use o upload acima)</span>
											<input value={draft.imageMobile} onChange={(e) => patch(b.id, { imageMobile: e.target.value })} placeholder="https://… or /banner-mobile.svg" className={inputClass} />
										</label>
									</div>

									{dirty && (
										<div className="flex items-center gap-2">
											<button onClick={() => save(b.id)} disabled={busy}
												className="flex items-center gap-2 rounded-xl brand-gradient px-4 py-2 text-xs font-bold text-white disabled:opacity-60">
												<Save className="h-3.5 w-3.5" /> Save changes
											</button>
											<button onClick={() => patch(b.id, toDraft(b))} disabled={busy}
												className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary">
												Discard
											</button>
										</div>
									)}
								</div>
							);
						})}
					</div>
				)}

				<div className="flex items-start gap-3 rounded-2xl border border-border bg-white p-4 text-xs text-muted-foreground">
					<Images className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
					<p>
						Paused slides are hidden from the storefront. If every slide is paused, the storefront falls back to its
						built-in defaults so the hero is never empty.
					</p>
				</div>
			</div>
		</AdminLayout>
	);
};

export default BannersPage;
