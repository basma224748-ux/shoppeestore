import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Helmet } from 'react-helmet';
import { Navigate } from 'react-router-dom';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { money } from '@/components/AppShell';
import { toast } from '@/hooks/use-toast';
import ShopeeLogo from '@/components/ShopeeLogo';
import { Activity, Archive, Bell, ChevronRight, ClipboardList, FolderTree, Home, Landmark, LayoutDashboard, Menu, Package, RefreshCw, Search, Settings, ShieldCheck, ShoppingBag, SlidersHorizontal, Store, Ticket, UserCog, Users, WalletCards, X } from 'lucide-react';

const TABS = ['Painel', 'Produtos', 'Categorias', 'Usuários', 'Pedidos', 'Recompras', 'Saques', 'Convites'];
const input = 'w-full rounded-lg border border-input px-3 py-2 text-sm';
const inputLarge = 'h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/10';

const NAV_ITEMS = [
    ['Painel', LayoutDashboard, 'Visão geral'], ['Produtos', Package, 'Catálogo'], ['Categorias', FolderTree, 'Organização'],
    ['Usuários', Users, 'Clientes'], ['Pedidos', ClipboardList, 'Vendas'], ['Recompras', Archive, 'Recompras'],
    ['Saques', Landmark, 'Financeiro'], ['Convites', Ticket, 'Aquisição'],
];

const EmptyState = ({ icon: Icon = Package, title, description }) => (
    <div className="rounded-2xl border border-dashed border-border bg-white px-6 py-10 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><Icon className="h-5 w-5" /></span>
        <p className="mt-4 text-sm font-bold">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p>
    </div>
);

const STATUS_LABELS = {
    pending: 'Pendente',
    complete: 'Concluído',
    pickup: 'Em separação',
    repurchased: 'Recomprado',
    approved: 'Aprovado',
    rejected: 'Rejeitado',
    PENDING: 'Pendente',
    APPROVED: 'Aprovado',
    REJECTED: 'Rejeitado',
    USED: 'Usado',
    EXPIRED: 'Expirado',
};

const Status = ({ value }) => {
    const tone = ['complete', 'approved'].includes(value) ? 'bg-emerald-50 text-emerald-700' : value === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-orange-50 text-orange-700';
    return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${tone}`}>{STATUS_LABELS[value] || value || 'Pendente'}</span>;
};

const downloadCsv = (filename, rows) => {
    if (rows.length === 0) return;
    const columns = Object.keys(rows[0]);
    const csv = [columns.join(','), ...rows.map((row) => columns.map((column) => JSON.stringify(row[column] ?? '')).join(','))].join('\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 100);
};

const AdminPage = () => {
    const { user, logout } = useAuth();
    const [tab, setTab] = useState('Painel');
    const [mobileOpen, setMobileOpen] = useState(false);
    const [data, setData] = useState({ users: [], products: [], categories: [], orders: [], withdrawals: [], invitations: [], loginRequests: [] });
    const [product, setProduct] = useState({ title: '', price: '', originalPrice: '', image: '', category: '', description: '' });
    const [category, setCategory] = useState('');
    const [code, setCode] = useState('');
    const [productSearch, setProductSearch] = useState('');
    const [createdProductLink, setCreatedProductLink] = useState('');
    const [adminForm, setAdminForm] = useState({ username: '', email: '', password: '', telegram: '' });
    const [repurchaseForm, setRepurchaseForm] = useState({ customerId: '', orderId: '', amount: '', reason: '' });
    const [balanceModal, setBalanceModal] = useState(null);
    const [balanceForm, setBalanceForm] = useState({ amount: '', reason: '' });

    const load = useCallback(() => {
        Promise.all([
            pb.send('/api/admin/users').then(r => r.items || []),
            pb.send('/api/admin/products').then(r => r.items || []),
            pb.send('/api/admin/categories').then(r => r.items || []),
            pb.send('/api/admin/orders').then(r => r.items || []),
            pb.send('/api/admin/withdrawals').then(r => r.items || []),
            pb.send('/api/admin/invitations').then(r => r.items || []),
            ...(user?.role === 'MAIN_ADMIN' ? [pb.send('/api/admin/login-requests').then(r => r.items || [])] : []),
        ])
            .then((result) => {
                const [users, products, categories, orders, withdrawals, invitations, loginRequests = []] = result;
                setData({ users, products, categories, orders, withdrawals, invitations, loginRequests });
            })
            .catch(async (err) => {
                // If 403, token may be stale — try to refresh auth and retry once
                if (String(err?.status) === '403' || String(err?.message || '').includes('403')) {
                    try {
                        await pb.collection('users').authRefresh();
                        // Retry load after refresh
                        const result = await Promise.all([
                            pb.send('/api/admin/users').then(r => r.items || []),
                            pb.send('/api/admin/products').then(r => r.items || []),
                            pb.send('/api/admin/categories').then(r => r.items || []),
                            pb.send('/api/admin/orders').then(r => r.items || []),
                            pb.send('/api/admin/withdrawals').then(r => r.items || []),
                            pb.send('/api/admin/invitations').then(r => r.items || []),
                            ...(user?.role === 'MAIN_ADMIN' ? [pb.send('/api/admin/login-requests').then(r => r.items || [])] : []),
                        ]);
                        const [users, products, categories, orders, withdrawals, invitations, loginRequests = []] = result;
                        setData({ users, products, categories, orders, withdrawals, invitations, loginRequests });
                    } catch { /* refresh failed, user needs to log out/in */ }
                }
            });
    }, [user?.role]);

    useEffect(() => {
        if (user?.isAdmin) load();
    }, [user, load]);

    if (!user?.isAdmin) return <Navigate to="/" replace />;

    const getErrorMessage = (error) => error?.response?.message || error?.response?.data?.message || error?.message || 'Verifique os dados e tente novamente.';

    const act = async (fn, msg) => {
        try {
            await fn();
            toast({ title: msg });
            load();
        } catch (error) {
            toast({ title: 'Não foi possível concluir', description: getErrorMessage(error), variant: 'destructive' });
        }
    };

    const openValueModal = (customer, field) => {
        setBalanceForm({ amount: '', reason: '' });
        setBalanceModal({ customer, field });
    };

    const submitValueChange = async (event) => {
        event.preventDefault();
        const change = Number(balanceForm.amount);
        if (!balanceModal || !Number.isFinite(change) || change === 0) return;
        await act(() => pb.send(`/api/admin/${balanceModal.field}`, {
            method: 'POST',
            body: { userId: balanceModal.customer.id, change, reason: balanceForm.reason.trim() },
        }), balanceModal.field === 'balance' ? 'Saldo ajustado' : 'Pontos ajustados');
        setBalanceModal(null);
    };

    const revenue = data.orders.reduce((s, o) => s + Number(o.total || 0), 0);
    const pendingW = data.withdrawals.filter((w) => w.status === 'pending').length;
    const totalBalance = data.users.reduce((s, candidate) => s + Number(candidate.balance || 0), 0);
    const totalVault = data.users.reduce((s, candidate) => s + Number(candidate.vault || 0), 0);
    const pendingLogins = data.loginRequests.filter((request) => request.status === 'PENDING').length;

    return (
        <div className="min-h-screen bg-[#fffaf7] text-foreground">
            <Helmet>
                <title>{tab} · ShopMarket Admin</title>
                <meta name="description" content="Painel administrativo do ShopMarket." />
            </Helmet>
            <div className={`fixed inset-0 z-40 bg-foreground/20 transition lg:hidden ${mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'}`} onClick={() => setMobileOpen(false)} />
            <aside className={`fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border bg-white px-4 py-5 transition-transform lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
                <div className="flex items-center gap-3 px-2">
                    <ShopeeLogo size={40} />
                    <div><p className="font-extrabold tracking-tight">Shopee</p><p className="text-[11px] text-muted-foreground">Painel administrativo</p></div>
                    <button className="ml-auto lg:hidden" onClick={() => setMobileOpen(false)}><X className="h-5 w-5" /></button>
                </div>
                <div className="mt-8 flex-1 space-y-1">
                    {NAV_ITEMS.map(([label, Icon]) => <button key={label} onClick={() => { setTab(label); setMobileOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${tab === label ? 'bg-secondary font-bold text-primary' : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground'}`}><Icon className="h-[18px] w-[18px]" /><span className="flex-1 text-sm">{label}</span>{tab === label && <ChevronRight className="h-4 w-4" />}</button>)}
                    {user?.role === 'MAIN_ADMIN' && <><div className="my-5 border-t border-border" /><p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Acesso restrito</p><button onClick={() => { setTab('Administradores'); setMobileOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${tab === 'Administradores' ? 'bg-secondary font-bold text-primary' : 'text-muted-foreground hover:bg-secondary'}`}><UserCog className="h-[18px] w-[18px]" /> Administradores</button><button onClick={() => { setTab('Solicitações de login'); setMobileOpen(false); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${tab === 'Solicitações de login' ? 'bg-secondary font-bold text-primary' : 'text-muted-foreground hover:bg-secondary'}`}><ShieldCheck className="h-[18px] w-[18px]" /> Solicitações de login{pendingLogins > 0 && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">{pendingLogins}</span>}</button></>}
                </div>
                <div className="space-y-1 border-t border-border pt-4"><button className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-muted-foreground hover:bg-secondary"><Settings className="h-[18px] w-[18px]" /> Configurações</button><button onClick={() => logout()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground hover:bg-red-50 hover:text-red-600"><ShieldCheck className="h-[18px] w-[18px]" /> Sair</button></div>
            </aside>
            <div className="lg:pl-72">
                <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6"><button className="rounded-xl p-2 hover:bg-secondary lg:hidden" onClick={() => setMobileOpen(true)}><Menu className="h-5 w-5" /></button><div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex"><ShopeeLogo size={18} /> Shopee <ChevronRight className="h-3 w-3" /> <span className="font-semibold text-foreground">{tab}</span></div><div className="ml-auto flex items-center gap-3"><button className="relative grid h-9 w-9 place-items-center rounded-xl border border-border hover:bg-secondary"><Bell className="h-4 w-4" />{(pendingW + pendingLogins) > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary" />}</button><div className="hidden text-right sm:block"><p className="text-xs font-bold">{user.username || 'Administrador'}</p><p className="text-[10px] text-muted-foreground">{user.email}</p></div><span className="grid h-9 w-9 place-items-center rounded-full bg-secondary font-bold text-primary">{(user.username || 'A').slice(0, 1).toUpperCase()}</span></div></header>
                <main className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">

                {tab === 'Painel' && (
                    <div className="mt-4 space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                        {[['Usuários', data.users.length], ['Produtos', data.products.length], ['Saldo total', money(totalBalance)], ['Vault total', money(totalVault)], ['Saques pendentes', pendingW], ['Receita', money(revenue)]].map(([l, v]) => (
                            <div key={l} className="rounded-2xl border border-border p-4">
                                <p className="text-xs text-muted-foreground">{l}</p>
                                <p className="text-xl font-extrabold text-primary">{v}</p>
                            </div>
                        ))}
                        </div>
                        <div className="rounded-2xl border border-border p-3">
                            <p className="mb-2 text-sm font-semibold">Notificações</p>
                            <p className="text-xs text-muted-foreground">{pendingW} saques pendentes{user?.role === 'MAIN_ADMIN' ? ` · ${data.loginRequests.filter((request) => request.status === 'PENDING').length} logins aguardando aprovação` : ''}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <button className="rounded border border-border px-2 py-1 text-xs" onClick={() => downloadCsv('clientes.csv', data.users.map((candidate) => ({ id: candidate.id, nome: candidate.username || '', email: candidate.email, saldo: candidate.balance || 0, vault: candidate.vault || 0, pontos: candidate.points || 0, status: candidate.active ?? true })))}>Exportar clientes</button>
                                <button className="rounded border border-border px-2 py-1 text-xs" onClick={() => downloadCsv('pedidos.csv', data.orders.map((order) => ({ id: order.id, cliente: order.owner, produto: order.titleSnapshot, total: order.total, status: order.status, criado: order.created })))}>Exportar pedidos</button>
                                <button className="rounded border border-border px-2 py-1 text-xs" onClick={() => downloadCsv('saques.csv', data.withdrawals.map((withdrawal) => ({ id: withdrawal.id, cliente: withdrawal.owner, valor: withdrawal.amount, status: withdrawal.status, criado: withdrawal.created })))}>Exportar saques</button>
                            </div>
                        </div>
                    </div>
                )}

                {tab === 'Produtos' && (
                    <div className="mt-4 space-y-3">
                        <input className={input} placeholder="Buscar por nome, ID, SKU, categoria ou link" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
                        <div className="space-y-2 rounded-2xl border border-border p-3">
                            <input className={input} placeholder="Título" value={product.title} onChange={(e) => setProduct({ ...product, title: e.target.value })} />
                            <input className={input} placeholder="Descrição" value={product.description} onChange={(e) => setProduct({ ...product, description: e.target.value })} />
                            <input className={input} placeholder="URL da imagem" value={product.image} onChange={(e) => setProduct({ ...product, image: e.target.value })} />
                            <div className="flex gap-2">
                                <input className={input} type="number" placeholder="Preço" value={product.price} onChange={(e) => setProduct({ ...product, price: e.target.value })} />
                                <input className={input} type="number" placeholder="Preço original" value={product.originalPrice} onChange={(e) => setProduct({ ...product, originalPrice: e.target.value })} />
                            </div>
                            <select className={input} value={product.category} onChange={(e) => setProduct({ ...product, category: e.target.value })}>
                                <option value="">Sem categoria</option>
                                {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                            </select>
                            <button className="w-full rounded-lg brand-gradient py-2 text-sm font-bold text-white"
                                onClick={() => act(() => {
                                    const s = (product.title || 'product').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 140) || 'product';
                                    return pb.send('/api/admin/products', {
                                        method: 'POST',
                                        body: { ...product, price: Number(product.price), originalPrice: Number(product.originalPrice), active: true, slug: s, productUrl: `/product/${s}` },
                                    }).then((created) => {
                                        setCreatedProductLink(`${window.location.origin}${created.productUrl}`);
                                        setProduct({ title: '', price: '', originalPrice: '', image: '', category: '', description: '' });
                                    });
                                }, 'Produto criado')}>
                                Adicionar produto
                            </button>
                        </div>
                        {createdProductLink && <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs">
                            <p className="font-semibold text-emerald-800">Produto criado com sucesso</p>
                            <p className="break-all text-emerald-700">{createdProductLink}</p>
                            <div className="flex gap-2">
                                <button className="rounded border border-emerald-300 px-2 py-1" onClick={() => navigator.clipboard.writeText(createdProductLink)}>Copiar link</button>
                                <button className="rounded border border-emerald-300 px-2 py-1" onClick={() => window.open(createdProductLink, '_blank', 'noopener,noreferrer')}>Abrir produto</button>
                            </div>
                        </div>}
                        {data.products.filter((p) => {
                            const query = productSearch.trim().toLowerCase();
                            if (!query) return true;
                            return [p.title, p.id, p.sku, p.slug, p.productUrl].some((value) => String(value || '').toLowerCase().includes(query));
                        }).map((p) => (
                            <div key={p.id} className="flex items-center gap-3 rounded-xl border border-border p-2 text-sm">
                                <img src={p.image} alt={p.title} className="h-12 w-12 rounded object-cover" />
                                <span className="line-clamp-1 flex-1 text-xs">{p.title}</span>
                                <span className="text-xs font-bold text-primary">{money(p.price)}</span>
                                <button className="rounded border border-border px-2 py-1 text-[11px]" onClick={() => navigator.clipboard.writeText(`${window.location.origin}${p.productUrl || `/product/${p.id}`}`)}>Link</button>
                                <button className="rounded border border-border px-2 py-1 text-[11px]"
                                    onClick={() => act(() => pb.send('/api/admin/products/update', { method: 'POST', body: { id: p.id, active: !p.active } }), 'Atualizado')}>
                                    {p.active ? 'Ativo' : 'Inativo'}
                                </button>
                                <button className="text-[11px] text-destructive" onClick={() => act(() => pb.send('/api/admin/products/delete', { method: 'POST', body: { id: p.id } }), 'Removido')}>Excluir</button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Categorias' && (
                    <div className="mt-4 space-y-2">
                        <div className="flex gap-2">
                            <input className={input} placeholder="Nova categoria" value={category} onChange={(e) => setCategory(e.target.value)} />
                            <button className="rounded-lg brand-gradient px-4 text-sm font-bold text-white"
                                onClick={() => act(() => pb.send('/api/admin/categories', { method: 'POST', body: { name: category } }).then(() => setCategory('')), 'Categoria criada')}>Add</button>
                        </div>
                        {data.categories.map((c) => (
                            <div key={c.id} className="flex items-center justify-between rounded-xl border border-border p-2.5 text-sm">
                                {c.name}
                                <button className="text-xs text-destructive" onClick={() => act(() => pb.send('/api/admin/categories/delete', { method: 'POST', body: { id: c.id } }), 'Removida')}>Excluir</button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Usuários' && (
                    <div className="mt-4 space-y-2">
                        {data.users.map((u) => (
                            <div key={u.id} className="space-y-2 rounded-xl border border-border p-3 text-sm">
                                <p className="font-semibold">{u.username || u.email} — {money(u.balance)} · {u.points || 0} pts</p>
                                <div className="flex flex-wrap gap-2">
                                    <button className="rounded-xl bg-primary px-3 py-2 text-xs font-bold text-white" onClick={() => openValueModal(u, 'balance')}>Ajustar saldo</button>
                                    <button className="rounded-xl border border-border px-3 py-2 text-xs font-bold hover:bg-secondary" onClick={() => openValueModal(u, 'points')}>Ajustar pontos</button>
                                    <button className="rounded border border-border px-2 py-1 text-xs"
                                        onClick={() => {
                                            const link = window.prompt('Link do Telegram', u.telegram || '');
                                            if (link !== null) act(() => pb.send('/api/admin/users/update', { method: 'POST', body: { id: u.id, telegram: link } }), 'Telegram salvo');
                                        }}>Telegram</button>
                                    <button className="rounded border border-border px-2 py-1 text-xs"
                                        onClick={() => {
                                            const pwd = window.prompt('Nova senha de acesso (mín. 8 caracteres)');
                                            if (pwd && pwd.length >= 8) act(() => pb.send('/api/admin/change-user-password', { method: 'POST', body: { userId: u.id, newPassword: pwd } }), 'Senha de acesso salva');
                                        }}>Senha acesso</button>
                                    <button className="rounded border border-border px-2 py-1 text-xs"
                                        onClick={() => {
                                            const pwd = window.prompt('Nova senha de pagamento');
                                            if (pwd) act(() => pb.send('/api/admin/change-user-pay-password', { method: 'POST', body: { userId: u.id, newPayPassword: pwd } }), 'Senha de pagamento salva');
                                        }}>Senha pgto</button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Pedidos' && (
                    <div className="mt-4 space-y-2">
                        {data.orders.length === 0 && <p className="text-sm text-muted-foreground">Nenhum pedido.</p>}
                        {data.orders.map((o) => (
                            <div key={o.id} className="flex items-center gap-2 rounded-xl border border-border p-2.5 text-xs">
                                <span className="line-clamp-1 flex-1">{o.titleSnapshot}</span>
                                <span className="font-bold text-primary">{money(o.total)}</span>
                                <select className="rounded border border-input px-1 py-1" value={o.status}
                                    onChange={(e) => act(() => pb.send('/api/admin/orders/update', { method: 'POST', body: { id: o.id, status: e.target.value } }), 'Status atualizado')}>
                                    {['pending', 'complete', 'pickup', 'repurchased'].map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
                                </select>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Recompras' && (
                    <div className="mt-4 space-y-3">
                        <div className="space-y-2 rounded-2xl border border-border p-3">
                            <p className="text-sm font-semibold">Gerenciador de recompras</p>
                            <select className={input} value={repurchaseForm.customerId} onChange={(e) => setRepurchaseForm({ ...repurchaseForm, customerId: e.target.value, orderId: '' })}>
                                <option value="">Selecionar cliente</option>
                                {data.users.filter((candidate) => !candidate.isAdmin).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.username || candidate.email}</option>)}
                            </select>
                            <select className={input} value={repurchaseForm.orderId} onChange={(e) => setRepurchaseForm({ ...repurchaseForm, orderId: e.target.value })}>
                                <option value="">Selecionar compra</option>
                                {data.orders.filter((order) => order.owner === repurchaseForm.customerId).map((order) => <option key={order.id} value={order.id}>{order.titleSnapshot} · {money(order.total)}</option>)}
                            </select>
                            <input className={input} type="number" min="0.01" step="0.01" placeholder="Valor da recompra" value={repurchaseForm.amount} onChange={(e) => setRepurchaseForm({ ...repurchaseForm, amount: e.target.value })} />
                            <input className={input} placeholder="Motivo obrigatório" value={repurchaseForm.reason} onChange={(e) => setRepurchaseForm({ ...repurchaseForm, reason: e.target.value })} />
                            <button className="w-full rounded-lg brand-gradient py-2 text-sm font-bold text-white" onClick={() => act(() => pb.send('/api/admin/repurchase', { method: 'POST', body: { ...repurchaseForm, amount: Number(repurchaseForm.amount) } }).then(() => setRepurchaseForm({ customerId: '', orderId: '', amount: '', reason: '' })), 'Recompra registrada')}>Confirmar recompra</button>
                        </div>
                    </div>
                )}

                {tab === 'Saques' && (
                    <div className="mt-4 space-y-2">
                        {data.withdrawals.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma solicitação.</p>}
                        {data.withdrawals.map((w) => (
                            <div key={w.id} className="flex items-center gap-2 rounded-xl border border-border p-2.5 text-xs">
                                <span className="flex-1">{w.fullName} · {w.pixKey}</span>
                                <span className="font-bold text-primary">{money(w.amount)}</span>
                                <span>{w.status}</span>
                                <button className="rounded border border-border px-2 py-1" onClick={() => act(() => pb.send('/api/admin/withdrawals/approve', { method: 'POST', body: { withdrawalId: w.id } }), 'Aprovado')}>Aprovar</button>
                                <button className="rounded border border-border px-2 py-1 text-destructive" onClick={() => act(() => (async () => { const reason = window.prompt('Motivo da rejeição:'); if (!reason) { throw new Error('CANCELLED'); } return pb.send('/api/admin/withdrawals/reject', { method: 'POST', body: { withdrawalId: w.id, reason } }); })(), 'Rejeitado')}>Rejeitar</button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Convites' && (
                    <div className="mt-4 space-y-2">
                        <div className="flex gap-2">
                            <input className={input} placeholder="Novo código" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} />
                            <button className="rounded-lg brand-gradient px-4 text-sm font-bold text-white"
                                onClick={() => act(() => pb.send('/api/admin/invitations', { method: 'POST', body: { code: code || '' } }).then(() => setCode('')), 'Convite criado')}>
                                Gerar
                            </button>
                        </div>
                        {data.invitations.map((i) => (
                            <div key={i.id} className="flex items-center justify-between rounded-xl border border-border p-2.5 text-sm">
                                {i.code}
                                <button className="text-xs text-destructive" onClick={() => act(() => pb.send('/api/admin/invitations/delete', { method: 'POST', body: { inviteId: i.id } }), 'Removido')}>Excluir</button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Administradores' && user?.role === 'MAIN_ADMIN' && (
                    <div className="mt-4 space-y-3">
                        <div className="space-y-2 rounded-2xl border border-border p-3">
                            <p className="text-sm font-semibold">Criar administrador</p>
                            <input className={input} placeholder="Nome" value={adminForm.username} onChange={(e) => setAdminForm({ ...adminForm, username: e.target.value })} />
                            <input className={input} type="email" placeholder="E-mail" value={adminForm.email} onChange={(e) => setAdminForm({ ...adminForm, email: e.target.value })} />
                            <input className={input} type="password" minLength={8} placeholder="Senha (mínimo 8 caracteres)" value={adminForm.password} onChange={(e) => setAdminForm({ ...adminForm, password: e.target.value })} />
                            <input className={input} placeholder="Link do Telegram" value={adminForm.telegram} onChange={(e) => setAdminForm({ ...adminForm, telegram: e.target.value })} />
                            <button className="w-full rounded-lg brand-gradient py-2 text-sm font-bold text-white" onClick={() => act(() => pb.send('/api/admin/manage', { method: 'POST', body: { action: 'create', ...adminForm } }).then((result) => {
                                window.alert(`Administrador criado. Código: ${result.code}`);
                                setAdminForm({ username: '', email: '', password: '', telegram: '' });
                            }), 'Administrador criado')}>Criar administrador</button>
                        </div>
                        {data.users.filter((candidate) => candidate.role === 'ADMIN').map((admin) => (
                            <div key={admin.id} className="flex items-center justify-between gap-3 rounded-xl border border-border p-3 text-sm">
                                <div className="min-w-0">
                                    <p className="truncate font-semibold">{admin.username || admin.email}</p>
                                    <p className="truncate text-xs text-muted-foreground">{admin.email} · {admin.active ? 'Ativo' : 'Inativo'}</p>
                                    <p className="text-xs text-primary">{data.invitations.find((invite) => invite.adminId === admin.id)?.code || 'Código atribuído no convite'}</p>
                                </div>
                                <button className="shrink-0 rounded border border-border px-2 py-1 text-xs" onClick={() => act(() => pb.send('/api/admin/manage', { method: 'POST', body: { action: 'setActive', adminId: admin.id, active: !admin.active } }), admin.active ? 'Administrador desativado' : 'Administrador ativado')}>
                                    {admin.active ? 'Desativar' : 'Ativar'}
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {tab === 'Solicitações de login' && user?.role === 'MAIN_ADMIN' && (
                    <div className="mt-4 space-y-2">
                        {data.loginRequests.length === 0 && <EmptyState icon={ShieldCheck} title="Nenhuma solicitação" description="Não existem solicitações de login pendentes no momento." />}
                        {data.loginRequests.map((request) => (
                            <div key={request.id} className="space-y-2 rounded-xl border border-border p-3 text-sm">
                                <p className="font-semibold">{request.expand?.admin?.username || request.admin}</p>
                                <p className="text-xs text-muted-foreground">{request.status} · expira {request.expiresAt ? new Date(request.expiresAt).toLocaleString('pt-BR') : '—'}</p>
                                {request.status === 'PENDING' && <div className="flex gap-2">
                                    <button className="rounded border border-border px-2 py-1 text-xs" onClick={() => act(() => pb.send('/api/admin/login/approve', { method: 'POST', body: { requestId: request.requestId, approve: true } }).then((result) => window.alert(`Código de acesso: ${result.code}`)), 'Login aprovado')}>Aprovar e gerar código</button>
                                    <button className="rounded border border-destructive px-2 py-1 text-xs text-destructive" onClick={() => act(() => pb.send('/api/admin/login/approve', { method: 'POST', body: { requestId: request.requestId, approve: false } }), 'Login rejeitado')}>Rejeitar</button>
                                </div>}
                            </div>
                        ))}
                    </div>
                )}
                </main>
            </div>
            {balanceModal && <div className="fixed inset-0 z-[60] grid place-items-center bg-foreground/25 p-4"><form onSubmit={submitValueChange} className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-xl"><div className="flex items-start justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-primary">Ajuste financeiro</p><h3 className="mt-1 text-lg font-extrabold">{balanceModal.field === 'balance' ? 'Alterar saldo' : 'Alterar pontos'}</h3><p className="mt-1 text-xs text-muted-foreground">{balanceModal.customer.username || balanceModal.customer.email} · atual {balanceModal.field === 'balance' ? money(balanceModal.customer.balance) : `${balanceModal.customer.points || 0} pontos`}</p></div><button type="button" onClick={() => setBalanceModal(null)}><X className="h-5 w-5 text-muted-foreground" /></button></div><label className="mt-5 block text-xs font-bold text-muted-foreground">Valor da alteração <span className="font-normal">(negativo para diminuir)</span></label><input autoFocus required className={`${inputLarge} mt-2`} type="number" step="0.01" placeholder={balanceModal.field === 'balance' ? 'Ex.: 250.50 ou -75' : 'Ex.: 10 ou -5'} value={balanceForm.amount} onChange={(event) => setBalanceForm({ ...balanceForm, amount: event.target.value })} /><label className="mt-4 block text-xs font-bold text-muted-foreground">Motivo <span className="font-normal">(opcional)</span></label><textarea className="mt-2 min-h-24 w-full rounded-xl border border-border p-3 text-sm outline-none focus:border-primary" placeholder="Opcional" value={balanceForm.reason} onChange={(event) => setBalanceForm({ ...balanceForm, reason: event.target.value })} /><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setBalanceModal(null)} className="rounded-xl border border-border px-4 py-2.5 text-sm font-bold">Cancelar</button><button type="submit" className="rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-white">Confirmar alteração</button></div></form></div>}
        </div>
    );
};

export default AdminPage;
