import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, RefreshCw, Send, ShieldCheck, Wallet, ShoppingCart, Archive, MessageSquare, ChevronRight, Clock } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';


const ProfilePage = () => {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [refreshing, setRefreshing] = useState(false);

    const load = async () => {
        setRefreshing(true);
        try {
            await pb.collection('users').authRefresh();
        } catch {
            // ignore refresh errors silently
        } finally {
            setRefreshing(false);
        }
    };

    useEffect(() => { load(); }, []);

    return (
        <AppShell title="Account">
            <Helmet>
                <title>My Account — Shopee Marketplace</title>
                <meta name="description" content="View your balance, wallet, vault, points, purchases and manage your account." />
            </Helmet>
            <div className="space-y-3 p-3">
                {/* Balance Card */}
                <div className="rounded-2xl brand-gradient p-4 text-white">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-sm opacity-90">{user?.username || user?.email}</p>
                            <p className="mt-1 text-3xl font-extrabold">{money(user?.balance)}</p>
                            <p className="text-xs opacity-80">Account Balance</p>
                        </div>
                        <button type="button" title="Refresh account" onClick={load} disabled={refreshing}
                            className="rounded-full bg-white/20 p-2.5 disabled:opacity-60">
                            <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                        <div className="rounded-lg bg-white/20 p-2 text-center">
                            <p className="text-[10px] opacity-80">Vault</p>
                            <p className="text-sm font-bold">{money(user?.vault)}</p>
                        </div>
                        <div className="rounded-lg bg-white/20 p-2 text-center">
                            <p className="text-[10px] opacity-80">Points</p>
                            <p className="text-sm font-bold">{user?.points || 0}</p>
                        </div>
                        <div className="rounded-lg bg-white/20 p-2 text-center">
                            <p className="text-[10px] opacity-80">Balance</p>
                            <p className="text-sm font-bold">{money(user?.balance)}</p>
                        </div>
                    </div>
                </div>

                {/* Navigation Links */}
                <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white text-sm">
                    {[
                        ['/dashboard', Wallet, 'Dashboard'],
                        ['/purchases', ShoppingCart, 'My Purchases'],
                        ['/repurchases', Archive, 'My Repurchases'],
                        ['/withdrawals', Send, 'Withdrawals'],
                        ['/transaction-history', Clock, 'Transaction History'],
                        ['/customer-care', MessageSquare, 'Customer Care'],
                    ].map(([to, Icon, label]) => (
                        <Link key={to} to={to} className="flex items-center justify-between p-3.5">
                            <div className="flex items-center gap-3">
                                <Icon className="h-4 w-4 text-primary" />
                                <span>{label}</span>
                            </div>
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        </Link>
                    ))}
                </div>

                {/* Invite Code */}
                <div className="rounded-2xl border border-border bg-white p-3.5 text-sm">
                    Invite a friend: <span className="font-bold text-primary">{user?.inviteCode || 'SHOPE2026'}</span>
                </div>

                {/* Admin Link */}
                {user?.isAdmin && (
                    <Link to="/admin" className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5 text-sm">
                        <ShieldCheck className="h-4 w-4 text-primary" /> Admin Panel
                        <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" />
                    </Link>
                )}

                {/* Logout */}
                <button onClick={() => { logout(); navigate('/login'); }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-border bg-white p-3.5 text-sm font-semibold text-destructive">
                    <LogOut className="h-4 w-4" /> Sign Out
                </button>
            </div>
        </AppShell>
    );
};

export default ProfilePage;
