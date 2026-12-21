import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';
import { useTranslation } from 'react-i18next';

const OrdersPage = () => {
    const { t } = useTranslation();
    const tabs = [
        { key: 'all', label: t('orders.tabs.all') },
        { key: 'pending', label: t('orders.tabs.pending') },
        { key: 'complete', label: t('orders.tabs.complete') },
        { key: 'pickup', label: t('orders.tabs.pickup') },
        { key: 'repurchased', label: t('orders.tabs.repurchased') },
    ];
    const { user } = useAuth();
    const [orders, setOrders] = useState([]);
    const [tab, setTab] = useState('all');
    const [loading, setLoading] = useState(true);

    const load = () => {
        pb.collection('orders')
            .getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' })
            .then(setOrders)
            .catch(() => {})
            .finally(() => setLoading(false));
    };

    useEffect(load, [user.id]);

    const repurchase = async (o) => {
        try {
            await pb.send('/api/commerce/repurchase-request', {
                method: 'POST',
                body: { orderId: o.id },
            });
            toast({ title: t('orders.repurchaseRequested') });
            load();
        } catch (err) {
            const status = err?.status ?? err?.response?.status;
            const raw = err?.response?.message || err?.message || '';
            const title = (status === 404 || /requested resource/i.test(raw)) ? t('orders.repurchaseError') : raw;
            toast({ title: title || t('orders.repurchaseError'), variant: 'destructive' });
        }
    };

    const list = tab === 'all' ? orders : orders.filter((o) => o.status === tab);

    return (
        <AppShell title={t("orders.title")}>
            <Helmet>
                <title>{t("orders.title")} — Temu</title>
                <meta name="description" content="Acompanhe o status dos seus pedidos, recompre itens e veja o histórico de compras." />
            </Helmet>
            <div className="no-scrollbar flex gap-4 overflow-x-auto border-b border-border px-4 py-3 text-sm">
                {tabs.map((t) => (
                    <button key={t.key} onClick={() => setTab(t.key)}
                        className={`shrink-0 pb-1 ${tab === t.key ? 'border-b-2 border-primary font-semibold text-primary' : 'text-muted-foreground'}`}>
                        {t.label}
                    </button>
                ))}
            </div>
            {loading ? (
                <div className="m-4 h-24 animate-pulse rounded-2xl bg-muted" />
            ) : list.length === 0 ? (
                <p className="py-24 text-center text-sm text-muted-foreground">{t("orders.none")}</p>
            ) : (
                <div className="space-y-3 p-3">
                    {list.map((o) => (
                        <div key={o.id} className="rounded-2xl border border-border p-3">
                            <div className="flex justify-between text-[11px] text-muted-foreground">
                                <span>{o.id}</span>
                                <span>{new Date(o.created).toLocaleString('pt-BR')}</span>
                            </div>
                            <div className="mt-2 flex gap-3">
                                <ProductImage src={o.imageSnapshot} alt={o.titleSnapshot} className="h-16 w-16 rounded-lg object-cover" />
                                <div className="flex-1">
                                    <p className="line-clamp-2 text-xs">{o.titleSnapshot}</p>
                                    {o.variation && <p className="mt-0.5 text-[11px] text-muted-foreground">Variação: {o.variation}</p>}
                                    <p className="text-sm font-extrabold text-primary">{money(o.total)}</p>
                                    <p className="text-[11px] text-muted-foreground">Status: {o.status}</p>
                                </div>
                            </div>
                            {o.status === 'pending' && (
                                <button onClick={() => repurchase(o)} className="mt-3 w-full rounded-lg border border-border py-2 text-xs font-semibold active:scale-[0.99]">
                                    Solicitar recompra
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </AppShell>
    );
};

export default OrdersPage;
