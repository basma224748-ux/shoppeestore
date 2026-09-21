import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ClipboardList, Heart, Home, Search, ShieldCheck, ShoppingCart, User } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { useFavorites } from '@/contexts/FavoritesContext';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import TemuLogo from '@/components/TemuLogo';
import LanguageSelector from '@/components/LanguageSelector';

export const money = (n) => `R$${Number(n || 0).toFixed(2)}`;

const TopAction = ({ to, icon: Icon, label, badge = 0 }) => (
    <Link to={to} className="relative flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-foreground transition hover:text-primary">
        <span className="relative">
            <Icon className="h-5 w-5" strokeWidth={1.7} />
            {badge > 0 && (
                <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full brand-gradient px-1 text-[10px] font-bold text-white">
                    {badge}
                </span>
            )}
        </span>
        <span className="leading-none">{label}</span>
    </Link>
);

const AppShell = ({ children, title, showHeader = true, fluid = false }) => {
    const { pathname } = useLocation();
    const [params] = useSearchParams();
    const { count } = useCart();
    const { count: favCount } = useFavorites();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { t } = useTranslation();
    const [q, setQ] = useState(params.get('q') || '');
    const isHome = !title;
    const wide = isHome || fluid;

    useEffect(() => {
        setQ(params.get('q') || '');
    }, [params]);

    const tabs = [
        { to: '/', label: t('nav.home'), icon: Home },
        { to: '/favorites', label: 'Favoritos', icon: Heart },
        { to: '/orders', label: t('nav.orders'), icon: ClipboardList },
        { to: '/cart', label: t('nav.cart'), icon: ShoppingCart },
        { to: '/profile', label: t('nav.account'), icon: User },
    ];

    const submitSearch = (e) => {
        e.preventDefault();
        navigate(q.trim() ? `/?q=${encodeURIComponent(q.trim())}` : '/');
    };

    return (
        <div className="min-h-[100dvh] bg-muted">
            <div className="mx-auto flex min-h-[100dvh] w-full flex-col bg-background">
                {showHeader && (
                    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
                        <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-3 py-2.5 sm:gap-4 sm:px-4">
                            <Link to="/" className="flex shrink-0 items-center gap-1.5">
                                <TemuLogo size={34} />
                                <span className="text-xl font-extrabold leading-none text-primary">Temu</span>
                            </Link>

                            {isHome ? (
                                <form onSubmit={submitSearch} className="relative flex min-w-0 flex-1 items-center">
                                    <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground" />
                                    <input
                                        value={q}
                                        onChange={(e) => setQ(e.target.value)}
                                        placeholder="Buscar no Temu..."
                                        aria-label="Buscar produtos"
                                        className="h-10 w-full rounded-full border border-input bg-muted/60 pl-10 pr-16 text-sm outline-none transition focus:border-primary focus:bg-background"
                                    />
                                    <button
                                        type="submit"
                                        aria-label="Buscar"
                                        className="absolute right-1 grid h-8 w-8 place-items-center rounded-full brand-gradient text-white transition active:scale-95"
                                    >
                                        <Search className="h-4 w-4" />
                                    </button>
                                </form>
                            ) : (
                                <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <h1 className="truncate text-base font-bold tracking-tight">{title}</h1>
                                </div>
                            )}

                            <nav className="hidden items-center gap-1 md:flex">
                                {user?.isAdmin && (
                                    <Link
                                        to="/admin"
                                        title="Painel administrativo"
                                        className="flex flex-col items-center gap-0.5 px-2 py-1 text-[11px] font-medium text-primary"
                                    >
                                        <ShieldCheck className="h-5 w-5" />
                                        <span className="leading-none">Admin</span>
                                    </Link>
                                )}
                                <TopAction
                                    to={user ? '/profile' : '/login'}
                                    icon={User}
                                    label={user ? (user.username || t('nav.account')) : 'Entrar / Cadastrar'}
                                />
                                <TopAction to="/orders" icon={ClipboardList} label={t('nav.orders')} />
                                <TopAction to="/favorites" icon={Heart} label="Favoritos" badge={favCount} />
                                <TopAction to="/cart" icon={ShoppingCart} label={t('nav.cart')} badge={count} />
                            </nav>

                            <div className="flex shrink-0 items-center gap-1">
                                <Link
                                    to="/cart"
                                    aria-label={t('nav.cart')}
                                    className="relative grid h-9 w-9 place-items-center rounded-full text-foreground md:hidden"
                                >
                                    <ShoppingCart className="h-5 w-5" strokeWidth={1.8} />
                                    {count > 0 && (
                                        <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full brand-gradient px-1 text-[10px] font-bold text-white">
                                            {count}
                                        </span>
                                    )}
                                </Link>
                                <div className="hidden sm:block">
                                    <LanguageSelector />
                                </div>
                            </div>
                        </div>
                    </header>
                )}

                <main className={`mx-auto w-full flex-1 pb-24 md:pb-6 ${wide ? 'max-w-7xl' : 'max-w-2xl'}`}>{children}</main>

                <nav className="fixed bottom-0 z-30 w-full border-t border-border bg-background md:hidden">
                    <ul className="mx-auto grid max-w-7xl grid-cols-5">
                        {tabs.map(({ to, label, icon: Icon }) => {
                            const active = pathname === to;
                            return (
                                <li key={to}>
                                    <Link
                                        to={to}
                                        className={`flex min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] transition-colors active:scale-[0.98] ${
                                            active ? 'text-primary' : 'text-muted-foreground'
                                        }`}
                                    >
                                        <span className="relative">
                                            <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.8} />
                                            {(to === '/cart' && count > 0) && (
                                                <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                                                    {count}
                                                </span>
                                            )}
                                            {(to === '/favorites' && favCount > 0) && (
                                                <span className="absolute -right-2 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                                                    {favCount}
                                                </span>
                                            )}
                                        </span>
                                        {label}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </nav>
            </div>
        </div>
    );
};

export default AppShell;
