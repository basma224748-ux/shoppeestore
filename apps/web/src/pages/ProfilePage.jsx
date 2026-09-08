import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, LogOut, RefreshCw, Send, ShieldCheck, Wallet, ShoppingCart, Archive, MessageSquare, ChevronRight, Clock, Key, Landmark, Coins } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';


const ProfilePage = () => {
    const { t } = useTranslation();
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [refreshing, setRefreshing] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
    const [showPayPwdModal, setShowPayPwdModal] = useState(false);
    const [payPwdForm, setPayPwdForm] = useState({ currentPayPassword: '', newPayPassword: '', confirmPayPassword: '' });
    const [pwdBusy, setPwdBusy] = useState(false);
    const [redeemPts, setRedeemPts] = useState('');
    const [redeemBusy, setRedeemBusy] = useState(false);
    const [pointsRate, setPointsRate] = useState(1);
    const [pointsStep, setPointsStep] = useState(10);

    const load = async () => {
        setRefreshing(true);
        try {
            await pb.collection('users').authRefresh();
        } catch {
            // ignore refresh errors silently
        } finally {
            setRefreshing(false);
        }
        try {
            const st = await pb.send('/api/store/status');
            if (st?.pointsPerReais) setPointsRate(st.pointsPerReais);
            if (st?.purchasePointsStep) setPointsStep(st.purchasePointsStep);
        } catch { /* ignore */ }
    };

    useEffect(() => { load(); }, []);

    const redeemPoints = async () => {
        const pts = Number(redeemPts);
        if (!Number.isFinite(pts) || pts <= 0) { toast({ title: 'Informe uma quantidade de pontos', variant: 'destructive' }); return; }
        if (pts > (user?.points || 0)) { toast({ title: 'Pontos insuficientes', variant: 'destructive' }); return; }
        setRedeemBusy(true);
        try {
            const res = await pb.send('/api/points/redeem', { method: 'POST', body: { points: pts } });
            toast({ title: `Resgate feito: +${money(res.redeemedReais)} no saldo (${pts} pts)` });
            setRedeemPts('');
            await pb.collection('users').authRefresh();
        } catch (err) {
            toast({ title: err?.response?.message || 'Falha ao resgatar pontos', variant: 'destructive' });
        } finally { setRedeemBusy(false); }
    };

    const changePassword = async (e) => {
        e.preventDefault();
        if (pwdForm.newPassword !== pwdForm.confirmPassword) {
            toast({ title: t('profile.modal.passwordMismatch'), variant: 'destructive' });
            return;
        }
        setPwdBusy(true);
        try {
            await pb.send('/api/customer/change-password', {
                method: 'POST', body: { userId: user.id, currentPassword: pwdForm.currentPassword, newPassword: pwdForm.newPassword },
            });
            toast({ title: t('profile.modal.passwordChanged') });
            setShowPasswordModal(false);
            setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        } catch (err) {
            toast({ title: err?.response?.message || t('profile.modal.passwordError'), variant: 'destructive' });
        } finally { setPwdBusy(false); }
    };

    const changePayPassword = async (e) => {
        e.preventDefault();
        if (payPwdForm.newPayPassword !== payPwdForm.confirmPayPassword) {
            toast({ title: 'As senhas não coincidem', variant: 'destructive' });
            return;
        }
        setPwdBusy(true);
        try {
            await pb.send('/api/customer/change-pay-password', {
                method: 'POST', body: { userId: user.id, currentPayPassword: payPwdForm.currentPayPassword, newPayPassword: payPwdForm.newPayPassword },
            });
            toast({ title: t('profile.modal.payPasswordChanged') });
            setShowPayPwdModal(false);
            setPayPwdForm({ currentPayPassword: '', newPayPassword: '', confirmPayPassword: '' });
        } catch (err) {
            toast({ title: err?.response?.message || t('profile.modal.payPasswordError'), variant: 'destructive' });
        } finally { setPwdBusy(false); }
    };

    return (
        <AppShell title={t("profile.title")}>
            <Helmet>
                <title>{t("profile.title")} — Shopee</title>
                <meta name="description" content={t("profile.title")} />
            </Helmet>
            <div className="space-y-3 p-3">
                {/* Balance Card */}
                <div className="rounded-2xl brand-gradient p-4 text-white">
                    <div className="flex items-start justify-between gap-3">
                        <div>
                            <p className="text-sm opacity-90">{user?.username || user?.email}</p>
                            <p className="mt-1 text-3xl font-extrabold">{money(user?.balance)}</p>
                            <p className="text-xs opacity-80">{t("profile.balance")}</p>
                        </div>
                        <button type="button" title={t("profile.refresh")} onClick={load} disabled={refreshing}
                            className="rounded-full bg-white/20 p-2.5 disabled:opacity-60">
                            <RefreshCw className={`h-5 w-5 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                        <div className="rounded-lg bg-white/20 p-2 text-center">
                            <p className="text-[10px] opacity-80">{t("profile.vault")}</p>
                            <p className="text-sm font-bold">{money(user?.vault)}</p>
                        </div>
                        <div className="rounded-lg bg-white/20 p-2 text-center">
                            <p className="text-[10px] opacity-80">{t("profile.points")}</p>
                            <p className="text-sm font-bold">{user?.points || 0}</p>
                        </div>
                        <div className="rounded-lg bg-white/20 p-2 text-center">
                            <p className="text-[10px] opacity-80">{t("profile.balanceLabel")}</p>
                            <p className="text-sm font-bold">{money(user?.balance)}</p>
                        </div>
                    </div>
                </div>

                {/* Redeem Points */}
                <div className="rounded-2xl border border-border bg-white p-3.5 text-sm">
                    <div className="flex items-center gap-2 font-semibold">
                        <Coins className="h-4 w-4 text-primary" />
                        <span>Resgatar pontos</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                        Você tem <b>{user?.points || 0}</b> pontos · 1 ponto = {money(pointsRate)} ·
                        ganhe 1 ponto a cada {money(pointsStep)} em compras
                    </p>
                    <div className="mt-2 flex gap-2">
                        <input value={redeemPts} onChange={(e) => setRedeemPts(e.target.value)} inputMode="numeric"
                            placeholder="Quantidade de pontos"
                            className="w-full rounded-xl border border-border px-3 py-2 text-sm outline-none focus:border-primary" />
                        <button onClick={redeemPoints} disabled={redeemBusy || (user?.points || 0) <= 0}
                            className="shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                            {redeemBusy ? '...' : 'Resgatar'}
                        </button>
                    </div>
                </div>

                {/* Navigation Links */}
                <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white text-sm">
                    {[
                        ['/favorites', Heart, 'Favoritos'],
                        ['/dashboard', Wallet, t('profile.dashboard')],
                        ['/purchases', ShoppingCart, t('profile.myPurchases')],
                        ['/repurchases', Archive, t('profile.myRepurchases')],
                        ['/deposits', Landmark, 'Depositar'],
                        ['/withdrawals', Send, t('profile.withdrawals')],
                        ['/transaction-history', Clock, t('profile.transactionHistory')],
                        ['/customer-care', MessageSquare, t('profile.customerCare')],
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
                    {t("profile.inviteFriend")} <span className="font-bold text-primary">{user?.inviteCode || 'SHOPE2026'}</span>
                </div>

                {/* Password Change */}
                <div className="rounded-2xl border border-border bg-white p-3.5 text-sm space-y-2">
                    <button onClick={() => setShowPasswordModal(true)} className="flex w-full items-center gap-3">
                        <Key className="h-4 w-4 text-primary" />
                        <span>{t("profile.changePassword")}</span>
                    </button>
                    <button onClick={() => setShowPayPwdModal(true)} className="flex w-full items-center gap-3">
                        <Key className="h-4 w-4 text-primary" />
                        <span>{t("profile.changePayPassword")}</span>
                    </button>
                </div>

                {/* Password Change Modal */}
                {showPasswordModal && (
                    <div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
                        <form onSubmit={changePassword} className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
                            <h3 className="text-lg font-extrabold">{t("profile.modal.changePassword")}</h3>
                            <div className="mt-4 space-y-3">
                                <input required type="password" placeholder={t("profile.modal.currentPassword")} value={pwdForm.currentPassword}
                                    onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                                    className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                                <input required type="password" placeholder={t("profile.modal.newPassword")} minLength={8} value={pwdForm.newPassword}
                                    onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                                    className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                                <input required type="password" placeholder={t("profile.modal.confirmPassword")} value={pwdForm.confirmPassword}
                                    onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                                    className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                            </div>
                            <div className="mt-5 flex justify-end gap-2">
                                <button type="button" onClick={() => setShowPasswordModal(false)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancelar</button>
                                <button type="submit" disabled={pwdBusy} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{pwdBusy ? 'Salvando...' : 'Salvar'}</button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Payment Password Change Modal */}
                {showPayPwdModal && (
                    <div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4">
                        <form onSubmit={changePayPassword} className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl">
                            <h3 className="text-lg font-extrabold">{t("profile.modal.changePayPassword")}</h3>
                            <div className="mt-4 space-y-3">
                                <input required type="password" placeholder={t("profile.modal.currentPayPassword")} value={payPwdForm.currentPayPassword}
                                    onChange={(e) => setPayPwdForm({ ...payPwdForm, currentPayPassword: e.target.value })}
                                    className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                                <input required type="password" placeholder={t("profile.modal.newPayPassword")} value={payPwdForm.newPayPassword}
                                    onChange={(e) => setPayPwdForm({ ...payPwdForm, newPayPassword: e.target.value })}
                                    className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                                <input required type="password" placeholder="Confirmar nova senha" value={payPwdForm.confirmPayPassword}
                                    onChange={(e) => setPayPwdForm({ ...payPwdForm, confirmPayPassword: e.target.value })}
                                    className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                            </div>
                            <div className="mt-5 flex justify-end gap-2">
                                <button type="button" onClick={() => setShowPayPwdModal(false)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancelar</button>
                                <button type="submit" disabled={pwdBusy} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{pwdBusy ? 'Salvando...' : 'Salvar'}</button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Admin Link */}
                {user?.isAdmin && (
                    <Link to="/admin" className="flex items-center gap-3 rounded-2xl border border-border bg-white p-3.5 text-sm">
                        <ShieldCheck className="h-4 w-4 text-primary" /> {t("profile.adminPanel")}
                        <ChevronRight className="ml-auto h-4 w-4 text-muted-foreground" />
                    </Link>
                )}

                {/* Logout */}
                <button onClick={() => { logout(); navigate('/login'); }}
                    className="flex w-full items-center gap-3 rounded-2xl border border-border bg-white p-3.5 text-sm font-semibold text-destructive">
                    <LogOut className="h-4 w-4" /> Sair
                </button>
            </div>
        </AppShell>
    );
};

export default ProfilePage;
