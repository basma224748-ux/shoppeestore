import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';

const statusTone = (s) => s === 'approved' ? 'bg-emerald-50 text-emerald-700' : s === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-orange-50 text-orange-700';
const statusLabel = (s) => s === 'approved' ? 'Aprovado' : s === 'rejected' ? 'Rejeitado' : 'Pendente';

const DepositsPage = () => {
    const { user, refreshUser } = useAuth();
    const [deposits, setDeposits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ amount: '', method: 'Bybit Wallet', pixKey: '' });
    const [submitting, setSubmitting] = useState(false);
    const [copied, setCopied] = useState('');

    const copyText = async (label, text) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(label);
            setTimeout(() => setCopied(''), 1600);
        } catch { /* ignore */ }
    };

    const load = async () => {
        setLoading(true);
        try {
            const list = await pb.collection('deposits').getFullList({
                filter: pb.filter('owner = {:id}', { id: user.id }),
                sort: '-created',
            });
            setDeposits(list);
        } catch { /* ignore */ }
        setLoading(false);
    };

    useEffect(() => { load(); }, []);

    const submit = async (e) => {
        e.preventDefault();
        const amount = Number(form.amount);
        if (!Number.isFinite(amount) || amount <= 0) return;
        setSubmitting(true);
        try {
            await pb.send('/api/deposit', {
                method: 'POST',
                body: { amount, method: form.method, pixKey: form.pixKey.trim() },
            });
            toast({ title: 'Solicitação de depósito enviada' });
            setForm({ amount: '', method: 'Bybit Wallet', pixKey: '' });
            setShowForm(false);
            if (refreshUser) await refreshUser();
            load();
        } catch (err) {
            const msg = err?.response?.message || err?.message || 'Falha ao enviar solicitação';
            toast({ title: msg, variant: 'destructive' });
        } finally {
            setSubmitting(false);
        }
    };

    const balance = Number(user?.balance || 0);

    return (
        <AppShell title="Depositar">
            <Helmet>
                <title>Depositar — Shopee</title>
                <meta name="description" content="Deposite usando Bybit Pay / Wallet e veja o histórico." />
            </Helmet>
            <div className="space-y-3 p-3">
                {/* Balance Card */}
                <div className="rounded-2xl border border-border bg-white p-4">
                    <p className="text-xs text-muted-foreground">Saldo disponível</p>
                    <p className="mt-1 text-2xl font-extrabold text-primary">{money(balance)}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                        Depósitos são confirmados pela equipe após o pagamento.
                    </p>
                </div>

                <button onClick={() => setShowForm(!showForm)}
                    className="w-full rounded-xl brand-gradient py-3 text-sm font-bold text-white active:scale-[0.98]">
                    {showForm ? 'Cancelar' : 'Depositar'}
                </button>

                {showForm && (
                    <form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-white p-3">
                        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-3">
                            <p className="text-xs font-bold text-yellow-700 text-center">
                                Bybit Pay — QR Code de Pagamento
                            </p>
                            <div className="mx-auto mt-2 w-fit rounded-xl bg-black p-2 border border-yellow-500/30">
                                <img src="/bybit-pay-qr.png" alt="Bybit Pay QR code" className="h-48 w-auto rounded-lg object-contain" />
                            </div>
                            <div className="mt-3 flex flex-wrap justify-center gap-2">
                                <a href="https://i.bybit.com/r1abLq5" target="_blank" rel="noreferrer"
                                    className="rounded-lg bg-yellow-500 px-4 py-2 text-xs font-bold text-black hover:bg-yellow-400 active:scale-95 transition shadow-sm">
                                    Abrir Link Bybit Pay (i.bybit.com/r1abLq5)
                                </a>
                                <button type="button" onClick={() => copyText('link', 'https://i.bybit.com/r1abLq5')}
                                    className="rounded-lg border border-yellow-500/50 bg-white px-3 py-2 text-xs font-bold text-yellow-700 active:scale-95 transition">
                                    {copied === 'link' ? 'Copiado!' : 'Copiar Link'}
                                </button>
                            </div>
                            <p className="mt-2 text-center text-[11px] text-muted-foreground">
                                Escaneie o QR Code com o aplicativo da Bybit ou toque no botão acima para concluir o pagamento via Bybit Pay.
                            </p>
                        </div>

                        <div className="grid gap-2">
                            <label className="text-xs font-medium text-muted-foreground">Valor do depósito</label>
                            <input required type="number" min="1" step="0.01" placeholder="Ex.: 100.00"
                                value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}
                                className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                        </div>
                        <div className="grid gap-2">
                            <label className="text-xs font-medium text-muted-foreground">Forma de pagamento</label>
                            <select value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}
                                className="w-full rounded-xl border border-input px-3 py-2.5 text-sm">
                                <option value="Bybit Wallet">Bybit Pay / Bybit Wallet</option>
                            </select>
                        </div>
                        <div className="grid gap-2">
                            <label className="text-xs font-medium text-muted-foreground">ID da transação ou E-mail / UID da Bybit <span className="font-normal text-muted-foreground/70">(opcional)</span></label>
                            <input placeholder="Informe seu UID, E-mail Bybit ou ID da transação" value={form.pixKey}
                                onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
                                className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                        </div>

                        <div className="rounded-xl bg-muted p-3 text-xs">
                            <p className="font-bold">Como funciona</p>
                            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-muted-foreground">
                                <li>Abra o app Bybit, escaneie o QR Code ou acesse o link de pagamento.</li>
                                <li>Realize a transferência do valor desejado via Bybit Pay.</li>
                                <li>Informe o valor depositado acima para solicitar o crédito na sua conta.</li>
                            </ol>
                        </div>

                        <button type="submit" disabled={submitting || Number(form.amount) <= 0}
                            className="min-h-[44px] w-full rounded-xl brand-gradient text-sm font-bold text-white disabled:opacity-60">
                            {submitting ? 'Enviando...' : 'Solicitar depósito'}
                        </button>
                    </form>
                )}

                <h3 className="text-sm font-semibold">Histórico de depósitos</h3>
                {loading ? (
                    <div className="h-24 animate-pulse rounded-2xl bg-muted" />
                ) : deposits.length === 0 ? (
                    <p className="py-12 text-center text-sm text-muted-foreground">Nenhum depósito ainda.</p>
                ) : (
                    <div className="space-y-2">
                        {deposits.map((d) => (
                            <div key={d.id} className="rounded-2xl border border-border bg-white p-3">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm font-bold text-primary">{money(d.amount)}</p>
                                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(d.status)}`}>
                                        {statusLabel(d.status)}
                                    </span>
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {d.method || 'Bybit Wallet'}{d.pixKey ? ` · ${d.pixKey}` : ''}
                                </p>
                                {d.rejectionReason && (
                                    <p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">Motivo: {d.rejectionReason}</p>
                                )}
                                <p className="mt-1 text-[11px] text-muted-foreground">{new Date(d.created).toLocaleString('pt-BR')}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </AppShell>
    );
};

export default DepositsPage;