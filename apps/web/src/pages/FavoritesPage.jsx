import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import { useFavorites } from '@/contexts/FavoritesContext';

const FavoritesPage = () => {
    const { ids, ready } = useFavorites();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let alive = true;
        pb.send('/api/products')
            .then(r => alive && setProducts(r.items || []))
            .catch(() => {})
            .finally(() => alive && setLoading(false));
        return () => { alive = false; };
    }, []);

    const favs = products.filter((p) => ids.has(p.id));

    return (
        <AppShell title="Favoritos">
            <Helmet>
                <title>Favoritos — Shopee</title>
                <meta name="description" content="Seus produtos favoritos" />
            </Helmet>
            <div className="space-y-3 p-3">
                <h2 className="text-sm font-bold text-foreground">Meus favoritos ({favs.length})</h2>
                {!ready || loading ? (
                    <div className="grid grid-cols-2 gap-3">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-56 animate-pulse rounded-2xl bg-muted" />
                        ))}
                    </div>
                ) : favs.length === 0 ? (
                    <div className="grid place-items-center py-20 text-center">
                        <Heart className="h-10 w-10 text-muted-foreground/40" />
                        <p className="mt-3 text-sm text-muted-foreground">Você ainda não favoritou nenhum produto.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        {favs.map((p) => (
                            <Link
                                key={p.id}
                                to={`/product/${p.id}`}
                                className="overflow-hidden rounded-2xl border border-border bg-card transition active:scale-[0.98]"
                            >
                                <ProductImage src={p.image} alt={p.title} className="aspect-square w-full object-cover" />
                                <div className="space-y-1 p-2.5">
                                    <p className="line-clamp-2 text-xs leading-snug text-foreground">{p.title}</p>
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-sm font-extrabold text-primary">{money(p.price)}</span>
                                        {p.unitsSold > 0 && <span className="text-[11px] text-muted-foreground">{p.unitsSold} vendidos</span>}
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </AppShell>
    );
};

export default FavoritesPage;