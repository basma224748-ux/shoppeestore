import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import pb from '@/lib/pocketbaseClient';
import { useAuth } from '@/contexts/AuthContext';

const FavoritesContext = createContext(null);

export const FavoritesProvider = ({ children }) => {
    const { isAuthed } = useAuth();
    const [ids, setIds] = useState(new Set());
    const [ready, setReady] = useState(false);

    const load = useCallback(async () => {
        if (!isAuthed) {
            setIds(new Set());
            setReady(true);
            return;
        }
        try {
            const r = await pb.send('/api/favorites');
            setIds(new Set(r.items || []));
        } catch {
            setIds(new Set());
        }
        setReady(true);
    }, [isAuthed]);

    useEffect(() => {
        setReady(false);
        load();
    }, [load]);

    const isFavorite = useCallback((pid) => ids.has(pid), [ids]);

    const toggle = useCallback(async (pid) => {
        if (!isAuthed) return { authed: false };
        const prev = ids;
        const next = new Set(prev);
        if (next.has(pid)) next.delete(pid); else next.add(pid);
        setIds(next); // optimistic update
        try {
            const r = await pb.send('/api/favorites/toggle', { method: 'POST', body: { productId: pid } });
            return { authed: true, liked: r.liked };
        } catch (err) {
            setIds(prev); // revert on error
            throw err;
        }
    }, [ids, isAuthed]);

    const value = useMemo(
        () => ({ ids, ready, isFavorite, toggle, count: ids.size }),
        [ids, ready, isFavorite, toggle],
    );

    return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
};

export const useFavorites = () => useContext(FavoritesContext);

export default FavoritesContext;