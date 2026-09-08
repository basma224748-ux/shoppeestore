import { useEffect } from 'react';

// The main admin panel is a separate app. Point VITE_ADMIN_URL at its
// deployed origin in production; dev default matches apps/admin's port.
export const ADMIN_URL = import.meta.env.VITE_ADMIN_URL || 'http://localhost:3001';

const AdminRedirect = () => {
    useEffect(() => {
        window.location.href = ADMIN_URL;
    }, []);

    return (
        <div className="grid min-h-[100dvh] place-items-center bg-muted">
            <p className="text-sm text-muted-foreground">Abrindo o painel administrativo…</p>
        </div>
    );
};

export default AdminRedirect;