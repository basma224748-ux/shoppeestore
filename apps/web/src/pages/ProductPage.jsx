import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { useNavigate, useParams } from 'react-router-dom';
import { Link2, Minus, Plus } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useCart } from '@/contexts/CartContext';
import { toast } from '@/hooks/use-toast';

const ProductPage = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const { add } = useCart();
    const [product, setProduct] = useState(null);
    const [qty, setQty] = useState(1);
    const [error, setError] = useState(false);

    useEffect(() => {
        const load = async () => {
            try {
                const record = await pb.collection('products')
                    .getOne(id, { expand: 'category' });
                setProduct(record);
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
        };
        load();
    }, [id]);

    if (error) return <AppShell title="Detalhes do Produto"><p className="p-10 text-center text-sm text-muted-foreground">Produto não encontrado.</p></AppShell>;
    if (!product) return <AppShell title="Detalhes do Produto"><div className="m-4 h-72 animate-pulse rounded-2xl bg-muted" /></AppShell>;

    return (
        <AppShell title="Detalhes do Produto">
            <Helmet>
                <title>{`${product.title} — Shopee Marketplace`}</title>
                <meta name="description" content={`Compre ${product.title} por ${money(product.price)} com entrega rápida.`} />
            </Helmet>
            <img src={product.image} alt={product.title} className="aspect-square w-full object-cover" />
            <div className="space-y-3 p-4">
                <p className="text-sm leading-snug">{product.title}</p>
                <div className="flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-primary">{money(product.price)}</span>
                    <span className="text-sm text-muted-foreground line-through">{money(product.originalPrice)}</span>
                </div>
                {product.expand?.category && (
                    <span className="inline-block rounded-full bg-secondary px-3 py-1 text-[11px] font-semibold text-secondary-foreground">
                        {product.expand.category.name}
                    </span>
                )}
                <p className="text-xs leading-relaxed text-muted-foreground">{product.description}</p>

                <div className="flex items-center gap-3 border-t border-border pt-4">
                    <span className="text-sm font-semibold">Qtd.</span>
                    <div className="flex items-center rounded-lg border border-border">
                        <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-2"><Minus className="h-3.5 w-3.5" /></button>
                        <span className="w-8 text-center text-sm">{qty}</span>
                        <button onClick={() => setQty((q) => q + 1)} className="px-3 py-2"><Plus className="h-3.5 w-3.5" /></button>
                    </div>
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

            <div className="fixed bottom-[56px] z-20 w-full max-w-md border-t border-border bg-background p-3">
                <div className="flex gap-2">
                    <button
                        onClick={() => { add(product, qty); toast({ title: 'Adicionado ao carrinho' }); }}
                        className="min-h-[48px] flex-1 rounded-xl border border-primary text-sm font-semibold text-primary active:scale-[0.98]"
                    >
                        Adicionar ao carrinho
                    </button>
                    <button
                        onClick={() => navigate('/checkout', { state: { productId: product.id, qty } })}
                        className="min-h-[48px] flex-1 rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98]"
                    >
                        Comprar
                    </button>
                </div>
            </div>
        </AppShell>
    );
};

export default ProductPage;
