import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const CartContext = createContext(null);

const read = () => {
    try {
        return JSON.parse(localStorage.getItem('cart') || '[]');
    } catch {
        return [];
    }
};

const lineKey = (productId, variation = '') => `${productId}::${variation}`;

export const CartProvider = ({ children }) => {
    const [items, setItems] = useState(read);

    useEffect(() => {
        localStorage.setItem('cart', JSON.stringify(items));
    }, [items]);

    const value = useMemo(
        () => ({
            items,
            count: items.reduce((s, i) => s + i.qty, 0),
            total: items.reduce((s, i) => s + i.qty * i.price, 0),
            add: (product, qty = 1, variation = '') =>
                setItems((prev) => {
                    const key = lineKey(product.id, variation);
                    const found = prev.find((i) => i.key === key);
                    if (found) return prev.map((i) => (i.key === key ? { ...i, qty: i.qty + qty } : i));
                    return [...prev, { key, id: product.id, title: product.title, price: product.price, image: product.image, qty, variation }];
                }),
            setQty: (key, qty) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, qty: Math.max(1, qty) } : i))),
            remove: (key) => setItems((prev) => prev.filter((i) => i.key !== key)),
            clear: () => setItems([]),
        }),
        [items],
    );

    return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

export const useCart = () => useContext(CartContext);

export default CartContext;