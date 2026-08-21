import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

const ProtectedRoute = ({ children, redirectTo = '/login' }) => {
	const { isAuthed, isAdmin } = useAuth();
	if (!isAuthed) return <Navigate to={redirectTo} replace />;
	if (!isAdmin) return <Navigate to="/" replace />;
	return children;
};

export default ProtectedRoute;
