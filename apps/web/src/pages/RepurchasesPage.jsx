import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';

const statusTone = (s) => s === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700' : s === 'PENDING' ? 'bg-orange-50 text-orange-700' : 'bg-red-50 text-red-700';

const RepurchasesPage = () => {
    const { t } = useTranslation();
	const { user } = useAuth();
	const [repurchases, setRepurchases] = useState([]);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		pb.collection('repurchases')
			.getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created', expand: 'admin' })
			.then(setRepurchases)
			.catch(() => {})
			.finally(() => setLoading(false));
	}, [user.id]);

	return (
		<AppShell title={t("repurchases.title")}>
			<Helmet>
				<title>{t("repurchases.title")} — Shopee</title>
				<meta name="description" content="Veja todo o histórico de recompras e atualizações da carteira." />
			</Helmet>
			{loading ? (
				<div className="m-4 h-24 animate-pulse rounded-2xl bg-muted" />
			) : repurchases.length === 0 ? (					<p className="py-24 text-center text-sm text-muted-foreground">{t("repurchases.none")}</p>
			) : (
				<div className="space-y-3 p-3">
					{repurchases.map((r) => (
						<div key={r.id} className="rounded-2xl border border-border bg-white p-3">
							<div className="flex items-center justify-between">
								<p className="text-sm font-bold text-primary">{money(r.amount)}</p>
								<span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(r.status)}`}>{r.status}</span>
							</div>								<p className="mt-1 text-xs text-muted-foreground">{t("repurchases.vault")}: {money(r.previousVault)} → {money(r.newVault)}</p>
								<p className="mt-1 text-xs text-muted-foreground">{t("repurchases.reason")}: {r.reason}</p>
							<p className="mt-1 text-[11px] text-muted-foreground">Admin: {r.expand?.admin?.username || '—'} · {new Date(r.created).toLocaleString('pt-BR')}</p>
						</div>
					))}
				</div>
			)}
		</AppShell>
	);
};

export default RepurchasesPage;
