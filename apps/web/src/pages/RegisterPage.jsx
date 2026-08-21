import React, { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import ShopeeLogo from '@/components/ShopeeLogo';

const Field = ({ id, label, ...rest }) => (
    <div className="grid gap-2">
        <label htmlFor={id} className="text-xs font-medium text-muted-foreground">{label}</label>
        <input id={id} className="w-full rounded-xl border border-input px-4 py-3 text-sm outline-none focus:border-primary" {...rest} />
    </div>
);

const registrationError = (error) => {
    const message = String(error?.response?.message || error?.message || '').toLowerCase();
    const fieldErrors = error?.response?.data || error?.data || {};
    const fieldNames = Object.keys(fieldErrors).join(' ').toLowerCase();
    if (message.includes('username') || fieldNames.includes('username') || message.includes('nome de usuário')) {
        return 'Este nome de usuário já existe. Tente outro nome de usuário.';
    }
    if (message.includes('email') || fieldNames.includes('email') || message.includes('e-mail')) {
        return 'Este e-mail já está cadastrado. Tente outro e-mail.';
    }
    if (message.includes('invite') || message.includes('convite')) {
        return 'Código de convite inválido.';
    }
    if (message.includes('password') || message.includes('senha')) {
        return 'A senha precisa ter pelo menos 8 caracteres.';
    }
    return 'Não foi possível cadastrar. Verifique os dados e tente novamente.';
};

const RegisterPage = () => {
    const { signup } = useAuth();
    const navigate = useNavigate();
    const [form, setForm] = useState({ username: '', email: '', password: '', payPassword: '', code: '' });
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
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
            setError(registrationError(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="min-h-[100dvh] bg-muted">
            <Helmet>
                <title>Cadastrar — Shopee Marketplace</title>
                <meta name="description" content="Crie sua conta no marketplace com código de convite e comece a comprar com desconto." />
            </Helmet>
            <div className="mx-auto min-h-[100dvh] w-full max-w-md bg-background px-6 pb-10 pt-10">
                <div className="mb-6 flex items-center gap-2">
                    <ShopeeLogo size={32} />
                    <span className="text-xl font-extrabold text-primary">Shopee</span>
                </div>
                <h1 className="text-3xl font-bold">Cadastrar</h1>
                <Link to="/login" className="text-sm underline underline-offset-4">ou entrar</Link>
                <form onSubmit={submit} className="mt-6 space-y-4">
                    <Field id="u" label="Nome de usuário" required value={form.username} onChange={set('username')} />
                    <Field id="e" label="E-mail" type="email" required value={form.email} onChange={set('email')} />
                    <Field id="p" label="Senha" type="password" required minLength={8} value={form.password} onChange={set('password')} />
                    <Field id="pp" label="Senha de pagamento" type="password" required value={form.payPassword} onChange={set('payPassword')} />
                    <Field id="c" label="Código de convite" required placeholder="SHOPE2026" value={form.code} onChange={set('code')} />
                    {error && <p className="text-xs font-medium text-destructive">{error}</p>}
                    <button disabled={busy} type="submit" className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60">
                        {busy ? 'Cadastrando...' : 'Cadastrar'}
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
