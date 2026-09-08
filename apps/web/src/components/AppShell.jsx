import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ClipboardList, Globe, Heart, Home, ShieldCheck, ShoppingCart, User } from 'lucide-react';
import { useCart } from '@/contexts/CartContext';
import { useFavorites } from '@/contexts/FavoritesContext';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import ShopeeLogo from '@/components/ShopeeLogo';
import LanguageSelector from '@/components/LanguageSelector';

export const money = (n) => `R$${Number(n || 0).toFixed(2)}`;

const AppShell = ({ children, title, showHeader = true }) => {
    const { pathname } = useLocation();
    const { count } = useCart();
    const { count: favCount } = useFavorites();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { t } = useTranslation();
    const tabs = [
        { to: '/', label: t('nav.home'), icon: Home },
        { to: '/favorites', label: 'Favoritos', icon: Heart },
        { to: '/orders', label: t('nav.orders'), icon: ClipboardList },
        { to: '/cart', label: t('nav.cart'), icon: ShoppingCart },
        { to: '/profile', label: t('nav.account'), icon: User },
    ];

    return (
        <div className="min-h-[100dvh] bg-muted">
            <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col bg-background shadow-xl">
                {showHeader && (
                    <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
                        {title ? (
                            <div className="flex items-center gap-2">
                                <button onClick={() => navigate('/')} className="flex items-center gap-1.5">
                                    <ShopeeLogo size={26} />
                                </button>
                                <h1 className="text-base font-bold tracking-tight">{title}</h1>
                            </div>
                        ) : (
                            <button onClick={() => navigate('/')} className="flex items-center gap-2">
                                <ShopeeLogo size={28} />
                                <span className="text-lg font-extrabold text-primary">Shopee</span>
                            </button>
                        )}
                        <div className="flex items-center gap-2">
                            {user?.isAdmin && (
                                <Link
                                    to="/admin"
                                    title="Painel administrativo"
                                    className="flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition-colors hover:bg-primary/20"
                                >
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                    Admin
                                </Link>
                            )}
                            <LanguageSelector />
                        </div>
                    </header>
                )}

                <main className="flex-1 pb-24">{children}</main>

                <nav className="fixed bottom-0 z-30 w-full max-w-md border-t border-border bg-background">
                    <ul className="grid grid-cols-5">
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
