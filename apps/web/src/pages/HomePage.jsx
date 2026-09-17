import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
    ArrowRight,
    BadgeCheck,
    Baby,
    Bed,
    Bike,
    Book,
    Camera,
    Car,
    Coffee,
    Dumbbell,
    Flame,
    Footprints,
    Gamepad2,
    Gem,
    Gift,
    Headphones,
    Heart,
    Home as HomeIcon,
    Laptop,
    LayoutGrid,
    Package,
    Palette,
    PawPrint,
    ShieldCheck,
    Shirt,
    ShoppingCart,
    Smartphone,
    Sofa,
    Sparkles,
    Star,
    Truck,
    Tv,
    Utensils,
    Watch,
    X,
} from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import TemuLogo from '@/components/TemuLogo';
import HeroBanner from '@/components/HeroBanner';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { useFavorites } from '@/contexts/FavoritesContext';
import { toast } from '@/hooks/use-toast';

const categoryIcons = {
    Laptop, Car, Home: HomeIcon, Shirt, Smartphone, Tv, Headphones, Watch, Camera, Gamepad2,
    Dumbbell, Baby, PawPrint, Sparkles, Gem, Coffee, Utensils, Sofa, Bed, Book, Bike, Footprints,
    Palette, Package,
};

const CategoryIcon = ({ name, className }) => {
    const Icon = categoryIcons[name] || Package;
    return <Icon className={className} />;
};

// Used until the admin panel has configured slides (see /api/banners).
const DEFAULT_SLIDES = [
    { off: '90%', title: 'Compre inteligente, viva melhor', subtitle: 'Ofertas incríveis · Alta qualidade · Envio global' },
    { off: '70%', title: 'Ofertas do dia com preço de atacado', subtitle: 'Milhares de produtos novos todos os dias' },
    { off: '50%', title: 'Frete grátis em itens selecionados', subtitle: 'Entrega rápida para todo o Brasil' },
];

// Sem coleção de avaliações ainda: a nota é derivada do id do produto
// (estável por produto) apenas para o layout da vitrine.
const ratingOf = (id) => {
    const n = String(id || '').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return 4.1 + (n % 9) / 10;
};

const soldLabel = (n) => {
    const v = Number(n || 0);
    if (v >= 1000) return `${(v / 1000).toFixed(1).replace('.', ',')} mil vendidos`;
    return `${v} vendidos`;
};

const Stars = ({ rating }) => (
    <span className="flex items-center">
        {[1, 2, 3, 4, 5].map((i) => (
            <Star
                key={i}
                className={`h-3 w-3 ${i <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40'}`}
            />
        ))}
    </span>
);

const ProductCard = ({ p }) => {
    const navigate = useNavigate();
    const { isAuthed } = useAuth();
    const { isFavorite, toggle } = useFavorites();
    const { add } = useCart();
    const liked = isFavorite(p.id);
    const discount = p.originalPrice > p.price ? Math.round((1 - p.price / p.originalPrice) * 100) : 0;
    const rating = ratingOf(p.id);

    const onHeart = async (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!isAuthed) {
            toast({ title: 'Faça login para favoritar', variant: 'destructive' });
            navigate('/login');
            return;
        }
        try {
            await toggle(p.id);
            toast({ title: liked ? 'Removido dos favoritos' : 'Adicionado aos favoritos' });
        } catch {
            toast({ title: 'Não foi possível atualizar os favoritos', variant: 'destructive' });
        }
    };

    const onAdd = (e) => {
        e.preventDefault();
        e.stopPropagation();
        add(p, 1);
        toast({ title: 'Adicionado ao carrinho', description: p.title });
    };

    return (
        <Link
            to={`/product/${p.id}`}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition hover:shadow-md active:scale-[0.99]"
        >
            <div className="relative">
                <ProductImage src={p.image} alt={p.title} className="aspect-square w-full object-cover" />
                {discount > 0 && (
                    <span className="absolute left-2 top-2 rounded-full brand-gradient px-2 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                        -{discount}%
                    </span>
                )}
                <button
                    onClick={onHeart}
                    aria-label={liked ? 'Remover dos favoritos' : 'Adicionar aos favoritos'}
                    className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/90 shadow-sm transition active:scale-90 ${liked ? 'text-primary' : 'text-muted-foreground'}`}
                >
                    <Heart className={`h-4 w-4 ${liked ? 'fill-primary' : ''}`} />
                </button>
            </div>
            <div className="flex flex-1 flex-col gap-1 p-2.5">
                <p className="line-clamp-2 text-xs leading-snug text-foreground">{p.title}</p>
                <div className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                    <Stars rating={rating} />
                    <span>{rating.toFixed(1)}</span>
                    <span>·</span>
                    <span>{soldLabel(p.unitsSold)}</span>
                </div>
                <div className="mt-auto flex items-end justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-baseline gap-1.5">
                        <span className="text-sm font-extrabold text-primary">{money(p.price)}</span>
                        {p.originalPrice > p.price && (
                            <span className="text-[11px] text-muted-foreground line-through">{money(p.originalPrice)}</span>
                        )}
                    </div>
                    <button
                        onClick={onAdd}
                        aria-label="Adicionar ao carrinho"
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg brand-gradient text-white shadow-sm transition active:scale-90"
                    >
                        <ShoppingCart className="h-4 w-4" />
                    </button>
                </div>
            </div>
        </Link>
    );
};

const SkeletonGrid = () => (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-muted" />
        ))}
    </div>
);

const HomePage = () => {
    const [params] = useSearchParams();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [bestSellers, setBestSellers] = useState([]);
    const [bestLoading, setBestLoading] = useState(true);
    const [activeCat, setActiveCat] = useState('all');
    const [limit, setLimit] = useState(10);
    const [loading, setLoading] = useState(true);
    const [slides, setSlides] = useState(DEFAULT_SLIDES);
    const [slide, setSlide] = useState(0);

    const query = (params.get('q') || '').trim();
    const needle = query.toLowerCase();

    // Hero slides come from the admin panel; fall back to the built-in defaults.
    useEffect(() => {
        let alive = true;
        pb.send('/api/banners')
            .then(r => {
                const items = (r.items || []).filter(b => b && b.title);
                if (!alive || items.length === 0) return;
                setSlides(items.map(b => ({
                    id: b.id,
                    off: b.offer || '90%',
                    title: b.title,
                    subtitle: b.subtitle || '',
                    imageDesktop: b.imageDesktop || '',
                    imageMobile: b.imageMobile || '',
                })));
                setSlide(0);
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, []);

    useEffect(() => {
        if (slides.length < 2) return undefined;
        const t = setInterval(() => setSlide((s) => (s + 1) % slides.length), 5000);
        return () => clearInterval(t);
    }, [slides.length]);

    useEffect(() => {
        let alive = true;
        // Single fetch to avoid PocketBase auto-cancellation of parallel requests
        pb.send('/api/products')
            .then(r => {
                if (!alive) return;
                const items = r.items || [];
                setProducts(items);
                const cats = new Map();
                items.forEach(p => { if (p.category) cats.set(p.category.id, p.category); });
                setCategories(Array.from(cats.values()));
            })
            .catch(() => {})
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, []);

    useEffect(() => {
        let alive = true;
        pb.send('/api/best-sellers')
            .then(r => alive && setBestSellers(r.items || []))
            .catch(() => {})
            .finally(() => alive && setBestLoading(false));
        return () => {
            alive = false;
        };
    }, []);

    const filtered = useMemo(() => {
        let list = activeCat === 'all' ? products : products.filter((p) => p.category?.id === activeCat);
        if (needle) {
            list = list.filter((p) => `${p.title} ${p.description || ''} ${p.category?.name || ''}`.toLowerCase().includes(needle));
        }
        return list;
    }, [activeCat, needle, products]);

    // Top sellers feed the hero product collage (falls back to newest products).
    const heroProducts = useMemo(() => {
        const bySales = [...products].sort((a, b) => (b.unitsSold || 0) - (a.unitsSold || 0));
        return bySales.slice(0, 6);
    }, [products]);

    const pillClass = (active) =>
        `flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 transition ${
            active ? 'border-primary bg-secondary' : 'border-border bg-background hover:bg-muted'
        }`;

    return (
        <AppShell>
            <Helmet>
                <title>Temu — Ofertas do dia até 90% OFF</title>
                <meta name="description" content="Compre eletrônicos, moda, casa e automotivo com preços promocionais e entrega rápida no marketplace Temu." />
            </Helmet>

            <HeroBanner slides={slides} slide={slide} setSlide={setSlide} products={heroProducts} />

            <section className="mt-4 px-3 sm:px-4">
                <div className="no-scrollbar flex items-stretch gap-2 overflow-x-auto pb-1 lg:flex-wrap lg:overflow-visible">
                    <button onClick={() => setActiveCat('all')} className={pillClass(activeCat === 'all')}>
                        <span className="grid h-9 w-9 place-items-center rounded-xl brand-gradient text-white">
                            <LayoutGrid className="h-4 w-4" />
                        </span>
                        <span className="whitespace-nowrap text-xs font-semibold">Todas as categorias</span>
                    </button>
                    {categories.map((c) => (
                        <button key={c.id} onClick={() => setActiveCat(c.id)} className={pillClass(activeCat === c.id)}>
                            <span className="grid h-9 w-9 place-items-center rounded-xl bg-secondary text-primary">
                                <CategoryIcon name={c.icon} className="h-4 w-4" />
                            </span>
                            <span className="whitespace-nowrap text-xs font-semibold">{c.name}</span>
                        </button>
                    ))}
                </div>
            </section>

            <section id="deals" className="mt-5 scroll-mt-20 px-3 sm:px-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="flex items-center gap-1.5 text-base font-extrabold text-foreground">
                        {query ? (
                            <>Resultados para “{query}”</>
                        ) : (
                            <>
                                <Flame className="h-5 w-5 text-primary" /> Hoje: melhores ofertas
                            </>
                        )}
                    </h2>
                    {query ? (
                        <Link to="/" className="flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs font-semibold text-muted-foreground">
                            Limpar <X className="h-3.5 w-3.5" />
                        </Link>
                    ) : (
                        filtered.length > limit && (
                            <button
                                onClick={() => setLimit((l) => l + 10)}
                                className="flex items-center gap-1 text-xs font-semibold text-primary"
                            >
                                Ver mais <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                        )
                    )}
                </div>
                {loading ? (
                    <SkeletonGrid />
                ) : filtered.length === 0 ? (
                    <p className="py-16 text-center text-sm text-muted-foreground">
                        {query ? 'Nenhum produto encontrado para esta busca.' : 'Nenhum produto nesta categoria.'}
                    </p>
                ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
                        {filtered.slice(0, limit).map((p) => (
                            <ProductCard key={p.id} p={p} />
                        ))}
                    </div>
                )}
            </section>

            {!query && (
                <section className="mt-7 px-3 sm:px-4">
                    <h2 className="mb-3 text-base font-extrabold text-foreground">Mais vendidos</h2>
                    {bestLoading ? (
                        <SkeletonGrid />
                    ) : bestSellers.length === 0 ? (
                        <p className="py-16 text-center text-sm text-muted-foreground">Nenhum produto vendido ainda.</p>
                    ) : (
                        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
                            {bestSellers.slice(0, 10).map((p) => (
                                <ProductCard key={p.id} p={p} />
                            ))}
                        </div>
                    )}
                </section>
            )}

            <section className="mt-7 border-y border-border bg-secondary/50 px-3 py-4 sm:px-4">
                <div className="mx-auto flex max-w-7xl flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-2.5">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-background shadow-sm">
                            <TemuLogo size={26} />
                        </span>
                        <div>
                            <p className="text-sm font-extrabold uppercase tracking-wide text-primary">Só para novos usuários</p>
                            <p className="text-xs text-secondary-foreground">Pontos de boas-vindas e ofertas exclusivas de entrada</p>
                        </div>
                    </div>
                    <ul className="grid grid-cols-2 gap-2 text-[11px] font-medium text-muted-foreground sm:grid-cols-4 lg:gap-6">
                        {[
                            [Truck, 'Frete grátis', 'Itens selecionados'],
                            [ShieldCheck, 'Pagamento seguro', 'Carteira protegida'],
                            [BadgeCheck, 'Produtos originais', 'Vendedores verificados'],
                            [Gift, 'Recompensas', 'Pontos e convites'],
                        ].map(([Icon, t, d]) => (
                            <li key={t} className="flex items-start gap-2">
                                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                <span>
                                    <span className="block font-semibold text-foreground">{t}</span>
                                    {d}
                                </span>
                            </li>
                        ))}
                    </ul>
                    <Link
                        to="/register"
                        className="inline-flex shrink-0 items-center justify-center gap-1 rounded-full brand-gradient px-5 py-2.5 text-xs font-bold text-white transition active:scale-95"
                    >
                        Participar agora <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </div>
            </section>
        </AppShell>
    );
};

export default HomePage;
