import React from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import AppShell, { money } from '@/components/AppShell';
import ProductImage from '@/components/ProductImage';
import { useCart } from '@/contexts/CartContext';

const CartPage = () => {
    const { items, total, setQty, remove } = useCart();
    const navigate = useNavigate();

    return (
        <AppShell title="Carrinho">
            <Helmet>
                <title>Carrinho — Shopee Marketplace</title>
                <meta name="description" content="Revise os itens do seu carrinho e finalize a compra com pagamento pela carteira." />
            </Helmet>
            {items.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-24">
                    <p className="text-sm text-muted-foreground">Carrinho vazio</p>
                    <Link to="/" className="text-sm font-semibold text-primary">Continuar comprando</Link>
                </div>
            ) : (
                <div className="space-y-3 p-3">
                    {items.map((i) => (
                        <div key={i.key} className="flex gap-3 rounded-2xl border border-border p-2.5">
                            <ProductImage src={i.image} alt={i.title} className="h-20 w-20 rounded-xl object-cover" />
                            <div className="flex-1">
                                <p className="line-clamp-2 text-xs">{i.title}</p>
                                {i.variation && <p className="mt-0.5 text-[11px] text-muted-foreground">Variação: {i.variation}</p>}
                                <p className="mt-1 text-sm font-extrabold text-primary">{money(i.price)}</p>
                                <div className="mt-2 flex items-center gap-2">
                                    <div className="flex items-center rounded-lg border border-border">
                                        <button onClick={() => setQty(i.key, i.qty - 1)} className="px-2 py-1"><Minus className="h-3 w-3" /></button>
                                        <span className="w-7 text-center text-xs">{i.qty}</span>
                                        <button onClick={() => setQty(i.key, i.qty + 1)} className="px-2 py-1"><Plus className="h-3 w-3" /></button>
                                    </div>
                                    <button onClick={() => remove(i.key)} className="ml-auto text-muted-foreground"><Trash2 className="h-4 w-4" /></button>
                                </div>
                            </div>
                        </div>
                    ))}
                    <div className="flex items-center justify-between rounded-2xl bg-secondary p-4">
                        <span className="text-sm">Subtotal</span>
                        <span className="text-lg font-extrabold text-primary">{money(total)}</span>
                    </div>
                    <button
                        onClick={() => navigate('/checkout')}
                        className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white active:scale-[0.98]"
                    >
                        Finalizar compra
                    </button>
                </div>
            )}
        </AppShell>
    );
};

export default CartPage;
