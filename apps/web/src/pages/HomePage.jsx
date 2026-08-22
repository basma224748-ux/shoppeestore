import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link } from 'react-router-dom';
import { BadgeCheck, ChevronRight, Gift, ShieldCheck, Truck } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';

const banners = [
    'https://images.hostinger.com/aaa0ea6f-14e9-440c-83ff-946e86bc508d.png',
    'https://images.hostinger.com/42b40a71-1636-41da-9c60-115ef1f705c2.png',
];

const HomePage = () => {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [activeCat, setActiveCat] = useState('all');
    const [limit, setLimit] = useState(6);
    const [loading, setLoading] = useState(true);
    const [slide, setSlide] = useState(0);

    useEffect(() => {
        const t = setInterval(() => setSlide((s) => (s + 1) % banners.length), 4000);
        return () => clearInterval(t);
    }, []);

    useEffect(() => {
        let alive = true;
        Promise.all([
            pb.send('/api/products').then(r => r.items || []),
            pb.send('/api/products').then(r => {
                const cats = new Map();
                (r.items || []).forEach(p => { if (p.category) cats.set(p.category.id, p.category); });
                return Array.from(cats.values());
            }),
        ])
            .then(([p, c]) => {
                if (!alive) return;
                setProducts(p);
                setCategories(c);
            })
            .catch(() => {})
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, []);

    const filtered = activeCat === 'all' ? products : products.filter((p) => p.category === activeCat);

    return (
        <AppShell>
            <Helmet>
                <title>Shopee Marketplace — Ofertas do dia</title>
                <meta name="description" content="Compre eletrônicos, moda, casa e automotivo com preços promocionais e entrega rápida no marketplace Shopee." />
            </Helmet>

            <section className="relative mx-3 mt-3 overflow-hidden rounded-2xl">
                {banners.map((b, i) => (
                    <img
                        key={b}
                        src={b}
                        alt="Promoção"
                        className={`h-36 w-full object-cover transition-opacity duration-700 ${i === slide ? 'opacity-100' : 'absolute inset-0 opacity-0'}`}
                    />
                ))}
                <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 gap-1.5">
                    {banners.map((b, i) => (
                        <span key={b} className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-4 bg-primary' : 'w-1.5 bg-white/80'}`} />
                    ))}
                </div>
            </section>

            <section className="mt-4 px-3">
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                    <button
                        onClick={() => setActiveCat('all')}
                        className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                            activeCat === 'all' ? 'brand-gradient text-white' : 'bg-secondary text-secondary-foreground'
                        }`}
                    >
                        Todos
                    </button>
                    {categories.map((c) => (
                        <button
                            key={c.id}
                            onClick={() => setActiveCat(c.id)}
                            className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                                activeCat === c.id ? 'brand-gradient text-white' : 'bg-secondary text-secondary-foreground'
                            }`}
                        >
                            {c.name}
                        </button>
                    ))}
                </div>
            </section>

            <section className="mt-4 px-3">
                <h2 className="mb-2 text-sm font-bold text-foreground">Destaques do dia</h2>
                {loading ? (
                    <div className="grid grid-cols-2 gap-3">
                        {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-56 animate-pulse rounded-2xl bg-muted" />
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <p className="py-16 text-center text-sm text-muted-foreground">Nenhum produto nesta categoria.</p>
                ) : (
                    <div className="grid grid-cols-2 gap-3">
                        {filtered.slice(0, limit).map((p) => (
                            <Link
                                key={p.id}
                                to={`/product/${p.id}`}
                                className="overflow-hidden rounded-2xl border border-border bg-card transition active:scale-[0.98]"
                            >
                                <img src={p.image} alt={p.title} className="aspect-square w-full object-cover" loading="lazy" />
                                <div className="space-y-1 p-2.5">
                                    <p className="line-clamp-2 text-xs leading-snug text-foreground">{p.title}</p>
                                    <div className="flex items-baseline gap-1.5">
                                        <span className="text-sm font-extrabold text-primary">{money(p.price)}</span>
                                        <span className="text-[11px] text-muted-foreground line-through">{money(p.originalPrice)}</span>
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
                {filtered.length > limit && (
                    <button
                        onClick={() => setLimit((l) => l + 6)}
                        className="mt-4 flex w-full items-center justify-center gap-1 rounded-xl border border-primary py-2.5 text-sm font-semibold text-primary active:scale-[0.99]"
                    >
                        Ver mais <ChevronRight className="h-4 w-4" />
                    </button>
                )}
            </section>

            <section className="mt-6 space-y-2 bg-secondary/60 px-4 py-5">
                <h2 className="text-sm font-bold">Por que comprar conosco</h2>
                {[
                    [Truck, 'Frete grátis', 'Entrega rápida para todo o Brasil'],
                    [ShieldCheck, 'Pagamento seguro', 'Carteira digital protegida e PIX'],
                    [BadgeCheck, 'Produtos originais', 'Vendedores verificados e garantia'],
                    [Gift, 'Recompensas', 'Ganhe pontos e convide amigos'],
                ].map(([Icon, t, d]) => (
                    <div key={t} className="flex items-start gap-3 rounded-xl bg-background p-3">
                        <Icon className="mt-0.5 h-5 w-5 text-primary" />
                        <div>
                            <p className="text-sm font-semibold">{t}</p>
                            <p className="text-xs text-muted-foreground">{d}</p>
                        </div>
                    </div>
                ))}
            </section>
        </AppShell>
    );
};

export default HomePage;
