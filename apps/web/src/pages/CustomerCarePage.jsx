import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import { MessageSquare } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import AppShell from '@/components/AppShell';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/contexts/AuthContext';

const CustomerCarePage = () => {
    const { t } = useTranslation();
	const { user } = useAuth();
	const [care, setCare] = useState(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		pb.send(`/api/customer-care?customerId=${user.id}`)
			.then(setCare)
			.catch(() => setCare({ available: false, message: t('care.unavailable') }))
			.finally(() => setLoading(false));
	}, [user.id]);

	return (
		<AppShell title={t("care.title")}>
			<Helmet>
				<title>{t("care.title")} — Shopee</title>
				<meta name="description" content="Entre em contato com o suporte para obter ajuda." />
			</Helmet>
			<div className="p-3">
				{loading ? (
					<div className="h-32 animate-pulse rounded-2xl bg-muted" />
				) : care?.available ? (
					<div className="space-y-3 rounded-2xl border border-border bg-white p-4">
						<div className="flex items-center gap-3">
							<div className="grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
								<MessageSquare className="h-6 w-6" />
							</div>
							<div>
								<p className="text-sm font-bold">{t("care.support")}</p>
								<p className="text-xs text-muted-foreground">Admin: {care.adminName || t('care.support')}</p>
							</div>
						</div>
						<a href={care.link} target="_blank" rel="noopener noreferrer"
							className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98]">
							<MessageSquare className="h-4 w-4" /> Contatar no Telegram
						</a>
					</div>
				) : (
					<div className="rounded-2xl border border-border bg-white p-6 text-center">
						<div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-secondary text-muted-foreground">
							<MessageSquare className="h-5 w-5" />
						</div>
						<p className="mt-3 text-sm text-muted-foreground">
							{care?.message || t('care.unavailable')}
						</p>
					</div>
				)}
			</div>
		</AppShell>
	);
};

export default CustomerCarePage;
