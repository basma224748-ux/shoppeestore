import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { useNavigate, useParams } from 'react-router-dom';
import { Heart, Link2, Minus, Plus } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import { useCart } from '@/contexts/CartContext';
import { useFavorites } from '@/contexts/FavoritesContext';
import { toast } from '@/hooks/use-toast';
import { fetchReviews } from '@/lib/reviewsClient';
import ReviewsSection from '@/components/ReviewsSection';

const ProductPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { add } = useCart();
    const { isFavorite, toggle } = useFavorites();
    const [product, setProduct] = useState(null);
    const [qty, setQty] = useState(1);
    const [error, setError] = useState(false);
    const [unitsSold, setUnitsSold] = useState(0);
    const [variations, setVariations] = useState([]);
    const [selectedVariation, setSelectedVariation] = useState('');
    const [reviews, setReviews] = useState([]);
    const liked = isFavorite(id);

    const onHeart = async () => {
        try {
            const r = await toggle(id);
            if (!r.authed) {
                toast({ title: 'Faça login para favoritar', variant: 'destructive' });
                navigate('/login');
                return;
            }
            toast({ title: r.liked ? 'Adicionado aos favoritos' : 'Removido dos favoritos' });
        } catch {
            toast({ title: 'Não foi possível atualizar os favoritos', variant: 'destructive' });
        }
    };

    useEffect(() => {
        const load = async () => {
            try {
                const record = await pb.collection('products')
                    .getOne(id, { expand: 'category' });
                setProduct(record);
                try {
                    const vars = JSON.parse(record.variations || '[]');
                    if (Array.isArray(vars) && vars.length > 0) {
                        setVariations(vars.map((v) => String(v).trim()).filter(Boolean));
                        setSelectedVariation(vars[0]);
                    }
                } catch { /* noop */ }
                try {
                    const r = await pb.send('/api/products');
                    const found = (r.items || []).find((x) => x.id === record.id);
                    setUnitsSold(found?.unitsSold || 0);
                } catch { /* noop */ }
            } catch (err) {
                // Try fetching by slug if ID lookup fails
                try {
                    const record = await pb.collection('products')
                        .getFirstListItem(pb.filter('slug = {:id}', { id: String(id || '') }), { expand: 'category' });
                    setProduct(record);
                } catch (slugErr) {
                    console.error('Product not found:', slugErr);
                    setError(true);
                }
            }
            // Reviews are independent of product lookup (works for slug or id)
            fetchReviews(id).then((r) => setReviews(r.items || [])).catch(() => setReviews([]));
        };
        load();
    }, [id]);

    if (error) return <AppShell title="Detalhes do Produto"><p className="p-10 text-center text-sm text-muted-foreground">Produto não encontrado.</p></AppShell>;
    if (!product) return <AppShell title="Detalhes do Produto"><div className="m-4 h-72 animate-pulse rounded-2xl bg-muted" /></AppShell>;

    const metaImage = typeof product.image === 'string' && product.image.startsWith('/api/')
        ? pb.baseUrl + product.image
        : product.image;

    return (
        <AppShell title="Detalhes do Produto" fluid>
            <Helmet>
                <title>{`${product.title} — Temu Marketplace`}</title>
                <meta name="description" content={`Compre ${product.title} por ${money(product.price)} com entrega rápida.`} />
                <meta property="og:type" content="product" />
                <meta property="og:title" content={product.title} />
                <meta property="og:description" content={`${money(product.price)} — ${product.description || 'Compre na Temu com entrega rápida.'}`} />
                <meta property="og:url" content={window.location.href} />
                {product.image && <meta property="og:image" content={metaImage} />}
                {product.image && <meta property="og:image:alt" content={product.title} />}
                <meta name="twitter:card" content="summary_large_image" />
                <meta name="twitter:title" content={product.title} />
                <meta name="twitter:description" content={`${money(product.price)} — ${product.description || 'Compre na Temu com entrega rápida.'}`} />
                {product.image && <meta name="twitter:image" content={metaImage} />}
            </Helmet>
            <div className="mx-auto w-full max-w-5xl">
            <ProductImage src={product.image} alt={product.title} className="aspect-square w-full object-cover" />
            <div className="space-y-3 p-4">
                <p className="text-sm leading-snug">{product.title}</p>
                <div className="flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-primary">{money(product.price)}</span>
                    <span className="text-sm text-muted-foreground line-through">{money(product.originalPrice)}</span>
                    {unitsSold > 0 && <span className="text-xs text-muted-foreground">{unitsSold} vendidos</span>}
                </div>
                {product.expand?.category && (
                    <span className="inline-block rounded-full bg-secondary px-3 py-1 text-[11px] font-semibold text-secondary-foreground">
                        {product.expand.category.name}
                    </span>
                )}
                {variations.length > 0 && (
                    <div>
                        <p className="text-xs font-semibold text-muted-foreground">Selecionar variação</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                            {variations.map((v) => (
                                <button
                                    key={v}
                                    onClick={() => setSelectedVariation(v)}
                                    className={`min-w-12 rounded-xl border px-4 py-2 text-sm transition active:scale-95 ${
                                        selectedVariation === v
                                            ? 'border-primary bg-primary/5 font-bold text-primary'
                                            : 'border-border text-foreground'
                                    }`}
                                >
                                    {v}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
                {/* Buy actions above the description — always in flow, never overlapping content */}
                <div className="flex gap-2 pt-1">
                    <button
                        onClick={() => { add(product, qty, selectedVariation); toast({ title: 'Adicionado ao carrinho' }); }}
                        className="min-h-[48px] flex-1 rounded-xl border border-primary text-sm font-semibold text-primary active:scale-[0.98]"
                    >
                        Adicionar ao carrinho
                    </button>
                    <button
                        onClick={() => navigate('/checkout', { state: { productId: product.id, qty, variation: selectedVariation } })}
                        className="min-h-[48px] flex-1 rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98]"
                    >
                        Comprar
                    </button>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">{product.description}</p>
                <ReviewsSection reviews={reviews} rating={product.rating} />

                <div className="flex items-center gap-3 border-y border-border py-3">
                    <span className="text-sm font-semibold">Qtd.</span>
                    <div className="flex items-center rounded-lg border border-border">
                        <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="w-8 text-center text-sm">{qty}</span>
                        <button onClick={() => setQty((q) => q + 1)} className="px-3 py-2"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
                    <button
                        onClick={onHeart}
                        aria-label={liked ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                        className={`flex items-center gap-1 text-xs ${liked ? 'text-primary' : 'text-muted-foreground'}`}
                    >
                        <Heart className={`h-4 w-4 ${liked ? 'fill-primary' : ''}`} /> {liked ? 'Favoritado' : 'Favoritar'}
                    </button>
                    <button
                        onClick={() => {
                            navigator.clipboard?.writeText(window.location.href);
                            toast({ title: 'Link copiado' });
                        }}
                        className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"
                    >
                        <Link2 className="h-4 w-4" /> Copiar link
                    </button>
                </div>
            </div>

            </div>
        </AppShell>
    );
};

export default ProductPage;
