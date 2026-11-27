/**
 * Build-time product meta prerender.
 *
 * Telegram, WhatsApp and other link crawlers do not execute the SPA, so a plain
 * `/index.html` rewrite shows a generic preview for every shared product link.
 * This script writes a real HTML file for each product URL (`/product/<id>` and
 * `/product/<slug>`) with that product's title, price, image and OG/Twitter tags.
 * Vercel gives the filesystem precedence over the SPA rewrite in vercel.json, so
 * these files are served for product links while the SPA hydrates as usual.
 *
 * Product data is public, so the build only needs the PocketBase API base URL.
 * A failed fetch warns instead of failing the build.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const defaultOutDir = path.resolve(scriptDir, '../../../dist/apps/web');
const apiBase = (process.env.VITE_API_URL || 'https://shoppeestore-production.up.railway.app').replace(/\/+$/, '');
const storeBase = (process.env.VITE_STORE_URL || 'https://temubrshop.vercel.app').replace(/\/+$/, '');

const escapeHtml = (value) =>
	String(value ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&#39;');

const absoluteUrl = (src) => {
	const value = String(src || '').trim();
	if (!value) return '';
	if (/^https?:\/\//i.test(value)) return value;
	if (value.startsWith('/api/')) return apiBase + value;
	return storeBase + (value.startsWith('/') ? value : `/${value}`);
};

const brl = (amount) => `R$ ${Number(amount || 0).toFixed(2).replace('.', ',')}`;

// Stored links are SPA paths; anything else falls back to the id route that the
// storefront already resolves.
const productPath = (product) => {
	const stored = String(product.productUrl || '').trim();
	if (stored.startsWith('/product/') && !stored.includes('..')) return stored.replace(/\/+$/, '');
	return `/product/${product.id}`;
};

const buildMeta = (product) => {
	const title = String(product.title || 'Produto').trim();
	const price = brl(product.price);
	const summary = String(product.description || '').trim().slice(0, 180);
	const description = summary ? `${price} — ${summary}` : `${title} por ${price} na Temu: entrega rápida e proteção ao comprador.`;
	const url = storeBase + productPath(product);
	const image = absoluteUrl(product.image);

	const tags = [
		`<title>${escapeHtml(`${title} — ${price} | Temu`)}</title>`,
		`<meta name="description" content="${escapeHtml(description)}" />`,
		`<link rel="canonical" href="${escapeHtml(url)}" />`,
		'<meta property="og:type" content="product" />',
		'<meta property="og:site_name" content="Temu" />',
		`<meta property="og:title" content="${escapeHtml(title)}" />`,
		`<meta property="og:description" content="${escapeHtml(description)}" />`,
		`<meta property="og:url" content="${escapeHtml(url)}" />`,
		'<meta name="twitter:card" content="summary_large_image" />',
		`<meta name="twitter:title" content="${escapeHtml(title)}" />`,
		`<meta name="twitter:description" content="${escapeHtml(description)}" />`,
	];

	if (image) {
		tags.push(
			`<meta property="og:image" content="${escapeHtml(image)}" />`,
			`<meta property="og:image:alt" content="${escapeHtml(title)}" />`,
			`<meta name="twitter:image" content="${escapeHtml(image)}" />`,
		);
	}
	return tags.join('\n\t\t');
};

// Replaces the generic document tags so each file has exactly one title and one
// description, then injects the product block at the top of <head>.
const render = (template, meta) =>
	template
		.replace(/\s*<title>[\s\S]*?<\/title>/i, '')
		.replace(/\s*<meta\s+name="description"[^>]*>/i, '')
		.replace(/\s*<link\s+rel="canonical"[^>]*>/i, '')
		// Drop the site-level OG/Twitter tags so crawlers read a single product card.
		.replace(/\s*<meta\s+(?:property|name)="(?:og|twitter):[^"]*"[^>]*>/gi, '')
		.replace(/<head>/i, `<head>\n\t\t${meta}`);

const fetchProducts = async () => {
	const fields = 'id,title,description,price,originalPrice,image,slug,productUrl';
	const endpoints = [
		`${apiBase}/api/collections/products/records?perPage=500&skipTotal=1&fields=${fields}`,
		`${apiBase}/api/products?perPage=500`,
	];
	for (const endpoint of endpoints) {
		try {
			const response = await fetch(endpoint, { headers: { Accept: 'application/json' } });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const data = await response.json();
			const items = Array.isArray(data.items) ? data.items : [];
			if (items.length > 0) return items;
		} catch (error) {
			console.warn(`[meta] could not read ${endpoint}: ${error.message}`);
		}
	}
	return [];
};

export const prerenderProductMeta = async (outDir = defaultOutDir) => {
	let template;
	try {
		template = await readFile(path.join(outDir, 'index.html'), 'utf8');
	} catch {
		console.warn(`[meta] ${outDir}/index.html not found, skipping product meta`);
		return;
	}

	const products = await fetchProducts();
	if (products.length === 0) {
		console.warn('[meta] no products available, skipping product meta');
		return;
	}

	const productDir = path.join(outDir, 'product');
	// Products deleted or deactivated since the last build must not keep a stale card.
	await rm(productDir, { recursive: true, force: true });

	const written = new Set();
	for (const product of products) {
		if (!product?.id) continue;
		const paths = new Set([`/product/${product.id}`]);
		const slug = String(product.slug || '').trim();
		if (/^[a-z0-9-]+$/i.test(slug)) paths.add(`/product/${slug}`);
		const storedPath = productPath(product);
		if (storedPath.startsWith('/product/')) paths.add(storedPath);

		const page = render(template, buildMeta(product));
		for (const routePath of paths) {
			if (written.has(routePath)) continue;
			written.add(routePath);
			const rel = routePath.replace(/^\//, '');
			const dir = path.join(outDir, rel);
			await mkdir(dir, { recursive: true });
			await writeFile(path.join(dir, 'index.html'), page);
			// `/product/x` resolves either to `x/index.html` or `x.html`; write both.
			await writeFile(path.join(outDir, `${rel}.html`), page);
		}
	}

	console.log(`[meta] prerendered ${written.size} product pages from ${products.length} products`);
};

// Also runnable directly (`node scripts/prerender-product-meta.mjs`).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	await prerenderProductMeta();
}
