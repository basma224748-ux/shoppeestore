import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { useLocation, useNavigate } from 'react-router-dom';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import { useCart } from '@/contexts/CartContext';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';

const CheckoutPage = () => {
    const { t } = useTranslation();
    const { state } = useLocation();
    const navigate = useNavigate();
    const { user } = useAuth();
    const { items, total, clear } = useCart();
    const [direct, setDirect] = useState(null);
    const [busy, setBusy] = useState(false);
    const [failMsg, setFailMsg] = useState('');

    useEffect(() => {
        if (state?.productId) {
            pb.collection('products').getOne(state.productId).then((p) => setDirect({ ...p, qty: state.qty || 1, variation: state.variation || '' })).catch(() => {});
        }
    }, [state]);

    const lines = direct
        ? [{ id: direct.id, title: direct.title, image: direct.image, price: direct.price, qty: direct.qty, variation: direct.variation || '' }]
        : items;
    const sum = lines.reduce((s, i) => s + i.price * i.qty, 0) || (direct ? 0 : total);
    const balance = Number(user?.balance || 0);

    const pay = async () => {
        if (lines.length === 0) return;
        setBusy(true);
        setFailMsg('');
        try {
            await pb.send('/api/commerce/checkout', {
                method: 'POST',
                body: { items: lines.map((line) => ({ productId: line.id, qty: line.qty, variation: line.variation || '' })) },
            });
            await pb.collection('users').authRefresh();
            if (!direct) clear();
            toast({ title: t('checkout.pay') + ' ✓' });
            navigate('/orders');
        } catch (error) {
            setFailMsg(error?.response?.message || error?.message || 'Falha');
        } finally {
            setBusy(false);
        }
    };

    return (
        <AppShell title={t("checkout.title")}>
            <Helmet>
                <title>{t("checkout.title")} — Shopee</title>
                <meta name="description" content="Confirme os itens e pague com o saldo da sua carteira digital." />
            </Helmet>
            <div className="space-y-3 p-3">
                <div className="rounded-2xl border border-border">
                    <p className="border-b border-border p-3 text-xs font-semibold text-muted-foreground">{t("checkout.productSummary")}</p>
                    {lines.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">{t("checkout.noItems")}</p>}
                    {lines.map((l) => (
                        <div key={`${l.id}::${l.variation || ''}`} className="flex gap-3 p-3">
                            <ProductImage src={l.image} alt={l.title} className="h-16 w-16 rounded-lg object-cover" />
                            <div className="flex-1">
                                <p className="line-clamp-3 text-xs">{l.title}</p>
                                {l.variation && <p className="mt-0.5 text-[11px] text-muted-foreground">Variação: {l.variation}</p>}
                            </div>
                            <span className="text-xs text-muted-foreground">x{l.qty}</span>
                        </div>
                    ))}
                </div>
                <div className="space-y-2 rounded-2xl border border-border p-3 text-sm">
                    <div className="flex justify-between"><span>{t("checkout.productPrice")}</span><span>{money(sum)}</span></div>
                    <div className="flex justify-between"><span>{t("checkout.shipping")}</span><span>{money(0)}</span></div>
                    <div className="flex justify-between font-bold"><span>{t("checkout.totalPrice")}</span><span className="text-primary">{money(sum)}</span></div>
                </div>
                <div className="space-y-2 rounded-2xl border border-border p-3 text-sm">
                    <p className="text-xs font-semibold text-muted-foreground">{t("checkout.paymentMethod")}</p>
                    <div className="flex justify-between"><span>{t("checkout.walletBalance")}</span><span>{money(balance)}</span></div>
                    <div className="flex justify-between"><span>{t("checkout.paymentAmount")}</span><span className="font-bold text-primary">{money(sum)}</span></div>
                </div>
                <button onClick={pay} disabled={busy || lines.length === 0}
                    className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98] disabled:opacity-60">
                    {busy ? t('checkout.processing') : t('checkout.pay')}
                </button>
                {failMsg && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40">
                        <div className="rounded-2xl bg-white p-8 shadow-xl text-center">
                            <p className="text-2xl font-extrabold text-red-500">Fail</p>
                            <p className="mt-2 text-sm text-muted-foreground">{failMsg}</p>
                            <button onClick={() => setFailMsg('')} className="mt-4 rounded-xl border border-border px-6 py-2 text-sm font-bold">Fechar</button>
                        </div>
                    </div>
                )}
            </div>
        </AppShell>
    );
};

export default CheckoutPage;
