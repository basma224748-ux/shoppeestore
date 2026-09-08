import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import { useAuth } from '@/contexts/AuthContext';
import { useTranslation } from 'react-i18next';

const statusTone = (s) => s === 'complete' ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-700';

const PurchasesPage = () => {
    const { t } = useTranslation();
    const statusLabels = { pending: t('purchases.status.pending'), complete: t('purchases.status.complete'), pickup: t('purchases.status.pickup'), repurchased: t('purchases.status.repurchased') };
	const { user } = useAuth();
	const [orders, setOrders] = useState([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		pb.collection('orders')
			.getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' })
			.then(setOrders)
			.catch(() => {})
			.finally(() => setLoading(false));
	}, [user.id]);

	return (
		<AppShell title={t("purchases.title")}>
			<Helmet>
				<title>Minhas Compras — Shopee</title>
				<meta name="description" content="Veja todas as suas compras e seu status." />
			</Helmet>
			{loading ? (
				<div className="m-4 h-24 animate-pulse rounded-2xl bg-muted" />
			) : orders.length === 0 ? (					<p className="py-24 text-center text-sm text-muted-foreground">{t("purchases.none")}</p>
			) : (
				<div className="space-y-3 p-3">
					{orders.map((o) => (
						<div key={o.id} className="rounded-2xl border border-border bg-white p-3">
							<div className="flex justify-between text-[11px] text-muted-foreground">
								<span>{o.id}</span>
								<span>{new Date(o.created).toLocaleString('pt-BR')}</span>
							</div>
							<div className="mt-2 flex gap-3">
								{o.imageSnapshot && <ProductImage src={o.imageSnapshot} alt="" className="h-16 w-16 rounded-lg object-cover" />}
								<div className="flex-1">
									<p className="line-clamp-2 text-xs">{o.titleSnapshot}</p>
									<p className="text-sm font-extrabold text-primary">{money(o.total)}</p>
									<span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${statusTone(o.status)}`}>
										{statusLabels[o.status] || o.status}
									</span>
								</div>
							</div>
						</div>
					))}
				</div>
			)}
		</AppShell>
	);
};

export default PurchasesPage;
