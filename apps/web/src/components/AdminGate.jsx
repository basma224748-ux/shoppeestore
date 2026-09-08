import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ADMIN_URL } from '@/components/AdminRedirect';

// Legacy entry point to the (now consolidated) admin panel.
// The storefront no longer ships its own admin UI — admins are sent to
// the main admin app; everyone else goes back to the storefront home.
const AdminGate = () => {
    const { user } = useAuth();

    useEffect(() => {
        if (user?.isAdmin) window.location.href = ADMIN_URL;
    }, [user]);

    if (!user?.isAdmin) return <Navigate to="/" replace />;

    return (
        <div className="grid min-h-[100dvh] place-items-center bg-muted">
            <p className="text-sm text-muted-foreground">Abrindo o painel administrativo…</p>
        </div>
    );
};

export default AdminGate;