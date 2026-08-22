import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';
import ShopeeLogo from '@/components/ShopeeLogo';

const LoginPage = () => {
    const { t } = useTranslation();
    const { login, verifyAdminLogin } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [requestId, setRequestId] = useState('');
    const [code, setCode] = useState('');

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const auth = await login(email.trim(), password);
            if (auth?.status === 'PENDING') {
                setRequestId(auth.requestId);
                return;
            }
            navigate(auth?.record?.isAdmin ? '/admin' : '/');
        } catch {
            setError(t('auth.login.error'));
        } finally {
            setBusy(false);
        }
    };

    const verify = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            const auth = await verifyAdminLogin(requestId, code);
            navigate(auth?.record?.isAdmin ? '/admin' : '/');
        } catch {
            setError(t('auth.login.2fa.error'));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="min-h-[100dvh] bg-muted">
            <Helmet>
                <title>{t("auth.login.title")} — Shopee</title>
                <meta name="description" content="Acesse sua conta do marketplace para comprar, acompanhar pedidos e gerenciar sua carteira." />
            </Helmet>
            <div className="mx-auto min-h-[100dvh] w-full max-w-md bg-background px-6 pt-12">
                <div className="mb-8 flex items-center gap-2">
                    <ShopeeLogo size={32} />
                    <span className="text-xl font-extrabold text-primary">Shopee</span>
                </div>
                <h1 className="text-3xl font-bold">{t("auth.login.title")}</h1>
                <Link to="/register" className="text-sm underline underline-offset-4">
                    ou cadastre-se
                </Link>

                {requestId ? (
                    <form onSubmit={verify} className="mt-8 space-y-4">
                        <p className="rounded-xl border border-border bg-muted p-3 text-sm">Seu acesso de administrador aguarda aprovação do Main Admin. Insira o código de uso único quando ele for gerado.</p>
                        <div className="grid gap-2">
                            <label htmlFor="admin-code" className="text-xs font-medium text-muted-foreground">Código de aprovação</label>
                            <input id="admin-code" inputMode="numeric" required value={code} onChange={(e) => setCode(e.target.value)} className="w-full rounded-xl border border-input px-4 py-3 text-sm outline-none focus:border-primary" />
                        </div>
                        {error && <p className="text-xs font-medium text-destructive">{error}</p>}
                        <button disabled={busy} type="submit" className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white disabled:opacity-60">{busy ? t('auth.login.2fa.verifying') : t('auth.login.2fa.verify')}</button>
                    </form>
                ) : <form onSubmit={submit} className="mt-8 space-y-4">
                    <div className="grid gap-2">
                        <label htmlFor="email" className="text-xs font-medium text-muted-foreground">{t("auth.login.email")}</label>
                        <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                            className="w-full rounded-xl border border-input px-4 py-3 text-sm outline-none focus:border-primary" placeholder="seu@email.com" />
                    </div>
                    <div className="grid gap-2">
                        <label htmlFor="password" className="text-xs font-medium text-muted-foreground">{t("auth.login.password")}</label>
                        <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
                            className="w-full rounded-xl border border-input px-4 py-3 text-sm outline-none focus:border-primary" placeholder="••••••••" />
                    </div>
                    {error && <p className="text-xs font-medium text-destructive">{error}</p>}
                    <button disabled={busy} type="submit"
                        className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white transition active:scale-[0.98] disabled:opacity-60">
                        {busy ? t('auth.login.loading') : t('auth.login.submit')}
                    </button>
                </form>}
                <Link to="/" className="mt-6 block text-center text-xs text-muted-foreground">{t("auth.login.continue")}</Link>
            </div>
        </div>
    );
};

export default LoginPage;
