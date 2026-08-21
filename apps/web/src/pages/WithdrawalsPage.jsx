import React, { useEffect, useState } from 'react';
import { Helmet } from 'react-helmet';
import pb from '@/lib/pocketbaseClient';
import AppShell, { money } from '@/components/AppShell';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from '@/hooks/use-toast';

const statusTone = (s) => s === 'approved' ? 'bg-emerald-50 text-emerald-700' : s === 'rejected' ? 'bg-red-50 text-red-700' : s === 'processed' ? 'bg-blue-50 text-blue-700' : 'bg-orange-50 text-orange-700';

const WithdrawalsPage = () => {
	const { user, refreshUser } = useAuth();
	const [withdrawals, setWithdrawals] = useState([]);
	const [loading, setLoading] = useState(true);
	const [showForm, setShowForm] = useState(false);
	const [form, setForm] = useState({ fullName: '', pixKey: '', amount: '', payPassword: '' });
	const [settings, setSettings] = useState(null);
	const [submitting, setSubmitting] = useState(false);

	const load = async () => {
		setLoading(true);
		try {
			const [w, s] = await Promise.all([
				pb.collection('withdrawals').getFullList({ filter: pb.filter('owner = {:id}', { id: user.id }), sort: '-created' }),
				pb.send('/api/store/status').catch(() => null),
			]);
			setWithdrawals(w);
			if (s) setSettings(s);
		} catch { /* ignore */ }
		setLoading(false);
	};

	useEffect(() => { load(); }, []);

	const balance = Number(user?.balance || 0);
	const minWithdrawal = Number(settings?.minimumWithdrawal || 50);
	const maxWithdrawal = Number(settings?.maximumWithdrawal || 0);

	const submit = async (e) => {
		e.preventDefault();
		setSubmitting(true);
		try {
			await pb.collection('withdrawals').create({
				owner: user.id,
				fullName: form.fullName,
				pixKey: form.pixKey,
				amount: Number(form.amount),
				payPassword: form.payPassword,
			});
			toast({ title: 'Solicitação de saque enviada' });
			setForm({ fullName: '', pixKey: '', amount: '', payPassword: '' });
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

	const withdrawalsEnabled = settings?.withdrawalsEnabled !== false;

	return (
		<AppShell title="Levantamento">
			<Helmet>
				<title>Levantamento — Shopee</title>
				<meta name="description" content="Solicite saques e veja o histórico de levantamentos." />
			</Helmet>
			<div className="space-y-3 p-3">
				{/* Balance Card */}
				<div className="rounded-2xl border border-border bg-white p-4">
					<p className="text-xs text-muted-foreground">Saldo disponível</p>
					<p className="mt-1 text-2xl font-extrabold text-primary">{money(balance)}</p>
					{minWithdrawal > 0 && <p className="mt-1 text-[11px] text-muted-foreground">Saque mínimo: {money(minWithdrawal)}</p>}
				</div>

				{withdrawalsEnabled ? (
					<>
						<button onClick={() => setShowForm(!showForm)}
							className="w-full rounded-xl brand-gradient py-3 text-sm font-bold text-white active:scale-[0.98]">
							{showForm ? 'Cancelar' : 'Sacar'}
						</button>
						{showForm && (
							<form onSubmit={submit} className="space-y-3 rounded-2xl border border-border bg-white p-3">
								<div className="grid gap-2">
									<label className="text-xs font-medium text-muted-foreground">Nome completo</label>
									<input required placeholder="Digite seu nome completo" value={form.fullName}
										onChange={(e) => setForm({ ...form, fullName: e.target.value })}
										className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
								</div>
								<div className="grid gap-2">
									<label className="text-xs font-medium text-muted-foreground">PIX ou conta bancária</label>
									<input required placeholder="Digite sua chave PIX ou conta bancária" value={form.pixKey}
										onChange={(e) => setForm({ ...form, pixKey: e.target.value })}
										className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
								</div>
								<div className="grid gap-2">
									<label className="text-xs font-medium text-muted-foreground">Valor</label>
									<div className="flex gap-2">
										<input required type="number" min={minWithdrawal} max={maxWithdrawal || undefined} step="0.01"
											placeholder={`Mínimo ${money(minWithdrawal)}`}
											value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}
											className="flex-1 rounded-xl border border-input px-3 py-2.5 text-sm" />
										<button type="button"
											onClick={() => setForm({ ...form, amount: String(balance) })}
											className="shrink-0 rounded-xl border border-primary px-3 py-2.5 text-xs font-bold text-primary">
											Tudo
										</button>
									</div>
									{Number(form.amount) > balance && (
										<p className="text-[11px] text-destructive">Saldo insuficiente</p>
									)}
								</div>
								<div className="grid gap-2">
									<label className="text-xs font-medium text-muted-foreground">Senha de pagamento</label>
									<input required type="password" placeholder="Digite sua senha de pagamento" value={form.payPassword}
										onChange={(e) => setForm({ ...form, payPassword: e.target.value })}
										className="w-full rounded-xl border border-input px-3 py-2.5 text-sm" />
								</div>

								{/* Summary */}
								<div className="rounded-xl bg-muted p-3 text-xs space-y-1">
									<div className="flex justify-between"><span className="text-muted-foreground">Saldo</span><span className="font-bold">{money(balance)}</span></div>
									<div className="flex justify-between"><span className="text-muted-foreground">Valor do saque</span><span className="font-bold">{money(form.amount || 0)}</span></div>
									<div className="flex justify-between"><span className="text-muted-foreground">Taxa de serviço</span><span className="font-bold">{money(0)}</span></div>
								</div>

								<button type="submit" disabled={submitting || Number(form.amount) <= 0 || Number(form.amount) > balance || !form.payPassword}
									className="min-h-[44px] w-full rounded-xl brand-gradient text-sm font-bold text-white disabled:opacity-60">
									{submitting ? 'Enviando...' : 'Confirmar saque'}
								</button>

								<p className="text-[11px] text-muted-foreground">
									Nota: Saque processado em T+1. Para prevenir lavagem de dinheiro, você pode sacar até 5 vezes por dia.
								</p>
							</form>
						)}
					</>
				) : (
					<div className="rounded-2xl border border-border bg-white p-4 text-center">
						<p className="text-sm text-muted-foreground">Saque está indisponível no momento.</p>
					</div>
				)}

				<h3 className="text-sm font-semibold">Histórico de saques</h3>
				{loading ? (
					<div className="h-24 animate-pulse rounded-2xl bg-muted" />
				) : withdrawals.length === 0 ? (
					<p className="py-12 text-center text-sm text-muted-foreground">Nenhuma solicitação de saque ainda.</p>
				) : (
					<div className="space-y-2">
						{withdrawals.map((w) => (
							<div key={w.id} className="rounded-2xl border border-border bg-white p-3">
								<div className="flex items-center justify-between">
									<p className="text-sm font-bold text-primary">{money(w.amount)}</p>
									<span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${statusTone(w.status)}`}>
										{w.status === 'pending' ? 'Pendente' : w.status === 'approved' ? 'Aprovado' : w.status === 'processed' ? 'Processado' : 'Rejeitado'}
									</span>
								</div>
								<p className="mt-1 text-xs text-muted-foreground">{w.fullName} · {w.pixKey}</p>
								{w.rejectionReason && (
									<p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">Motivo: {w.rejectionReason}</p>
								)}
								<p className="mt-1 text-[11px] text-muted-foreground">{new Date(w.created).toLocaleString('pt-BR')}</p>
							</div>
						))}
					</div>
				)}
			</div>
		</AppShell>
	);
};

export default WithdrawalsPage;
