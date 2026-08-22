import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import pb from '@/lib/pocketbaseClient';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(pb.authStore.record);

    useEffect(() => pb.authStore.onChange((_token, record) => setUser(record)), []);

    const value = useMemo(
        () => ({
            user,
            isAuthed: pb.authStore.isValid,
            login: async (email, password) => {
                const result = await pb.send('/api/admin/login/request', {
                    method: 'POST',
                    body: { email, password },
                });
                if (result?.token) {
                    pb.authStore.save(result.token, result.record);
                }
                return result;
            },
            verifyAdminLogin: async (requestId, code) => {
                const result = await pb.send('/api/admin/login/verify', {
                    method: 'POST',
                    body: { requestId, code },
                });
                pb.authStore.save(result.token, result.record);
                return result;
            },
            signup: async (email, password, extraFields = {}) => {
                const result = await pb.send('/api/register', {
                    method: 'POST',
                    body: { email, password, passwordConfirm: password, ...extraFields },
                });
                if (result?.token) {
                    pb.authStore.save(result.token, result.record);
                }
                return result;
            },
            logout: () => pb.authStore.clear(),
            refreshUser: async () => {
                if (!pb.authStore.isValid) return;
                try {
                    const record = await pb.collection('users').getOne(pb.authStore.record.id);
                    pb.authStore.save(pb.authStore.token, record);
                } catch { /* ignore */ }
            },
        }),
        [user],
    );

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);

export default AuthContext;
