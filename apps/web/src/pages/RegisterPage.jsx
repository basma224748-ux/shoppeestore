import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import ShopeeLogo from '@/components/ShopeeLogo';
import { Eye, EyeOff } from 'lucide-react';

const Field = ({ id, label, ...rest }) => (
    <div className="grid gap-2">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
        <input id={id} className="w-full rounded-xl border border-input px-4 py-3 text-sm outline-none focus:border-primary" {...rest} />
    </div>
);

const registrationError = (t) => (error) => {
    const message = String(error?.response?.message || error?.message || '').toLowerCase();
    const fieldErrors = error?.response?.data || error?.data || {};
    const fieldNames = Object.keys(fieldErrors).join(' ').toLowerCase();
    if (message.includes('username') || fieldNames.includes('username') || message.includes('nome de usuário')) {
        return t('auth.register.error.username');
    }
    if (message.includes('email') || fieldNames.includes('email') || message.includes('e-mail')) {
        return t('auth.register.error.email');
    }
    if (message.includes('invite') || message.includes('convite')) {
        return t('auth.register.error.invite');
    }
    if (message.includes('password') || message.includes('senha')) {
        return t('auth.register.error.password');
    }
    if (message.includes('disabled') || message.includes('maintenance')) {
        return t('auth.register.error.generic');
    }
    return error?.response?.message || error?.message || t('auth.register.error.generic');
};

const RegisterPage = () => {
    const { t } = useTranslation();
    const { signup } = useAuth();
    const navigate = useNavigate();
    const [form, setForm] = useState({ username: '', email: '', password: '', payPassword: '', code: '' });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [showPwd, setShowPwd] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        setError('');
        try {
            // Try the safe endpoint first (available after backend migration deploy)
            let inviteValid = false;
            try {
                const resp = await pb.send('/api/validate-invite', { method: 'POST', body: { code: form.code.trim() } });
                inviteValid = resp.valid;
            } catch {
                // Endpoint not deployed yet — fall back to collection query
                const results = await pb.collection('invitations').getFullList({ filter: `code = '${form.code.trim()}'` });
                inviteValid = results.length > 0 && !results[0].used;
            }
            if (!inviteValid) throw new Error('invite');
            await signup(form.email.trim(), form.password, {
                username: form.username.trim(),
                payPassword: form.payPassword,
                inviteCode: form.code.trim(),
            });
            navigate('/');
        } catch (err) {
            console.error('[register] error:', err);
            setError(registrationError(t)(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="min-h-[100dvh] bg-muted">
            <Helmet>
                <title>{t("auth.register.title")} — Shopee</title>
                <meta name="description" content="Crie sua conta no marketplace com código de convite e comece a comprar com desconto." />
            </Helmet>
            <div className="mx-auto min-h-[100dvh] w-full max-w-md bg-background px-6 pb-10 pt-10">
                <div className="mb-6 flex items-center gap-2">
                    <ShopeeLogo size={32} />
                    <span className="text-xl font-extrabold text-primary">Shopee</span>
                </div>
                <h1 className="text-3xl font-bold">{t("auth.register.title")}</h1>
                <Link to="/login" className="text-sm underline underline-offset-4">{t("auth.register.hasAccount")}</Link>
                <form onSubmit={submit} className="mt-6 space-y-4">
                    <Field id="u" label={t("auth.register.username")} required value={form.username} onChange={set('username')} />
                    <Field id="e" label={t("auth.register.email")} type="email" required value={form.email} onChange={set('email')} />
                    <div className="grid gap-2">
                        <label htmlFor="p" className="text-xs font-medium text-muted-foreground">{t("auth.register.password")}</label>
                        <div className="relative">
                            <input id="p" className="w-full rounded-xl border border-input px-4 py-3 pr-10 text-sm outline-none focus:border-primary" type={showPwd ? 'text' : 'password'} required minLength={8} value={form.password} onChange={set('password')} />
                            <button type="button" tabIndex={-1} onClick={() => setShowPwd((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                                {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                            </button>
                        </div>
                    </div>
                    <Field id="pp" label={t("auth.register.payPassword")} type="password" required value={form.payPassword} onChange={set('payPassword')} />
                    <Field id="c" label={t("auth.register.inviteCode")} required placeholder="SHOPE2026" value={form.code} onChange={set('code')} />
                    {error && <p className="text-xs font-medium text-destructive">{error}</p>}
                    <button disabled={busy} type="submit" className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60">
                        {busy ? t('auth.register.loading') : t('auth.register.submit')}
                    </button>
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                        Ao criar uma conta, concordo com a Política de Privacidade e Cookies e quero receber ofertas exclusivas por e-mail.
                    </p>
                </form>
            </div>
        </div>
    );
};

export default RegisterPage;
