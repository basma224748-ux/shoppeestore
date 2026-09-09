import React, { useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import QRCode from 'qrcode';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { buildPixPayload } from '@/lib/pixCode';

const statusTone = (s) => s === 'approved' ? 'bg-emerald-50 text-emerald-700' : s === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-orange-50 text-orange-700';
const statusLabel = (s) => s === 'approved' ? 'Aprovado' : s === 'rejected' ? 'Rejeitado' : 'Pendente';

const DEFAULT_USDT_ADDRESS = 'TX9zUsdtTRC20WalletAddress88888888';

const DepositsPage = () => {
    const { user, refreshUser } = useAuth();
    const [deposits, setDeposits] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState({ amount: '', method: 'USDT (TRC20)', pixKey: '' });
    const [submitting, setSubmitting] = useState(false);
    const [storePixKey, setStorePixKey] = useState('');
    const [qrDataUrl, setQrDataUrl] = useState('');
    const [copied, setCopied] = useState('');
    const [charge, setCharge] = useState(null);

    const walletAddress = storePixKey || DEFAULT_USDT_ADDRESS;

    const pixPayload = useMemo(
        () => walletAddress,
        [walletAddress],
    );

    useEffect(() => {
        let alive = true;
        if (!pixPayload) { setQrDataUrl(''); return; }
        QRCode.toDataURL(pixPayload, { margin: 1, width: 240, errorCorrectionLevel: 'M' })
            .then((url) => { if (alive) setQrDataUrl(url); })
            .catch(() => { if (alive) setQrDataUrl(''); });
        return () => { alive = false; };
    }, [pixPayload]);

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
            const [list, status] = await Promise.all([
                pb.collection('deposits').getFullList({
                    filter: pb.filter('owner = {:id}', { id: user.id }),
                    sort: '-created',
                }),
                pb.send('/api/store/status').catch(() => null),
            ]);
            setDeposits(list);
            if (status?.depositPixKey) setStorePixKey(status.depositPixKey);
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
            const res = await pb.send('/api/deposit', {
                method: 'POST',
                body: { amount, method: form.method, pixKey: form.pixKey.trim() },
            });
            toast({ title: 'Solicitação de depósito enviada' });
            if (res?.pixCopyPaste) {
                setCharge({ pixQrCode: res.pixQrCode, pixCopyPaste: res.pixCopyPaste, amount });
            }
            setForm({ amount: '', method: 'PIX', pixKey: '' });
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
                <meta name="description" content="Deposite usando sua conta bancária ou PIX e veja o histórico." />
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
                        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                            <p className="text-xs font-bold text-primary text-center">
                                {form.method.includes('Bybit') ? 'Bybit Pay — QR Code de Pagamento' : 'Carteira Digital USDT (TRC20)'}
                            </p>
                            {form.method.includes('Bybit') ? (
                                <div className="mx-auto mt-2 w-fit rounded-xl bg-black p-2 border border-yellow-500/30">
                                    <img src="/bybit-pay-qr.png" alt="Bybit Pay QR code" className="h-48 w-auto rounded-lg object-contain" />
                                </div>
                            ) : qrDataUrl ? (
                                <div className="mx-auto mt-2 w-fit rounded-xl bg-white p-2 border border-border">
                                    <img src={qrDataUrl} alt="QR code USDT TRC20" className="h-44 w-44" />
                                </div>
                            ) : null}
                            <p className="mt-2 text-center break-all font-mono text-xs font-bold text-foreground bg-white p-2 rounded-lg border border-border">{walletAddress}</p>
                            <div className="mt-2 flex flex-wrap justify-center gap-2">
                                <button type="button" onClick={() => copyText('wallet', walletAddress)}
                                    className="rounded-lg border border-primary/30 bg-white px-3 py-1.5 text-[11px] font-bold text-primary active:scale-95 transition">
                                    {copied === 'wallet' ? 'Copiado!' : 'Copiar endereço da carteira'}
                                </button>
                                {form.method.includes('Bybit') && (
                                    <a href="https://i.bybit.com/r1abLq5" target="_blank" rel="noreferrer"
                                        className="rounded-lg border border-yellow-500 bg-yellow-500/10 px-3 py-1.5 text-[11px] font-bold text-yellow-700 active:scale-95 transition">
                                        Abrir Link Bybit Pay
                                    </a>
                                )}
                            </div>
                            <p className="mt-2 text-center text-[11px] text-muted-foreground">
                                {form.method.includes('Bybit')
                                    ? 'Escaneie o QR Code do Bybit Pay com o app da Bybit ou abra o link acima para concluir o pagamento.'
                                    : 'Escaneie o QR Code ou copie o endereço da carteira USDT (TRC20) acima para realizar a transferência.'}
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
                                <option value="USDT (TRC20)">USDT (TRC20)</option>
                                <option value="Binance Pay">Binance Pay</option>
                                <option value="Bybit Wallet">Bybit Wallet</option>
                                <option value="PIX">PIX</option>
                            </select>
                        </div>
                        <div className="grid gap-2">
                            <label className="text-xs font-medium text-muted-foreground">Endereço da carteira ou TXID de origem <span className="font-normal text-muted-foreground/70">(opcional)</span></label>
                            <input placeholder="Endereço da carteira, e-mail da Binance ou TXID" value={form.pixKey}
                                onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
                                className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
                        </div>

                        <div className="rounded-xl bg-muted p-3 text-xs">
                            <p className="font-bold">Como funciona</p>
                            <ol className="mt-1 list-decimal space-y-0.5 pl-4 text-muted-foreground">
                                <li>Envie o valor em USDT (TRC20) ou via wallet digital para a carteira da loja.</li>
                                <li>Informe o valor e a forma de pagamento acima.</li>
                                <li>A equipe confirma o recebimento na blockchain/carteira e o saldo é creditado.</li>
                            </ol>
                        </div>

                        <button type="submit" disabled={submitting || Number(form.amount) <= 0}
                            className="min-h-[44px] w-full rounded-xl brand-gradient text-sm font-bold text-white disabled:opacity-60">
                            {submitting ? 'Enviando...' : 'Solicitar depósito'}
                        </button>
                    </form>
                )}

                {charge && (
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3">
                        <p className="text-sm font-bold text-emerald-800">Pagamento PIX gerado — escaneie para pagar</p>
                        <p className="text-xs text-emerald-700">Valor: {money(charge.amount)}</p>
                        {charge.pixQrCode && (
                            <div className="mx-auto mt-2 w-fit rounded-xl bg-white p-2">
                                <img src={`data:image/png;base64,${charge.pixQrCode}`} alt="QR code PIX do pagamento" className="h-44 w-44" />
                            </div>
                        )}
                        <div className="mt-2 flex flex-wrap justify-center gap-2">
                            <button type="button" onClick={() => copyText('charge', charge.pixCopyPaste)}
                                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-700">
                                {copied === 'charge' ? 'Copiado!' : 'Copiar código PIX'}
                            </button>
                        </div>
                        <p className="mt-2 text-center text-[11px] text-emerald-700">Depois de pagar, aguarde a confirmação automática ou da equipe.</p>
                    </div>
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
                                    {d.method || 'PIX'}{d.pixKey ? ` · ${d.pixKey}` : ''}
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