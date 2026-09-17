import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import ClientsPage from '@/pages/ClientsPage';
import ProductsPage from '@/pages/ProductsPage';
import ProductManagerPage from '@/pages/ProductManagerPage';
import CategoriesPage from '@/pages/CategoriesPage';
import BannersPage from '@/pages/BannersPage';
import PurchasesPage from '@/pages/PurchasesPage';
import RepurchasesPage from '@/pages/RepurchasesPage';
import WithdrawalsPage from '@/pages/WithdrawalsPage';
import DepositsPage from '@/pages/DepositsPage';
import BalancePage from '@/pages/BalancePage';
import PointsPage from '@/pages/PointsPage';
import AdminManagementPage from '@/pages/AdminManagementPage';
import InvitationCodesPage from '@/pages/InvitationCodesPage';
import CustomerCarePage from '@/pages/CustomerCarePage';
import LoginRequestsPage from '@/pages/LoginRequestsPage';
import TransactionsPage from '@/pages/TransactionsPage';
import AuditLogsPage from '@/pages/AuditLogsPage';
import ReportsPage from '@/pages/ReportsPage';
import SettingsPage from '@/pages/SettingsPage';

function App() {
	return (
		<AuthProvider>
			<Router>
				<Routes>
					<Route path="/login" element={<LoginPage />} />
					<Route path="/" element={<ProtectedRoute><Navigate to="/dashboard" replace /></ProtectedRoute>} />
					<Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
					<Route path="/clients" element={<ProtectedRoute><ClientsPage /></ProtectedRoute>} />
					<Route path="/products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
					<Route path="/product-manager" element={<ProtectedRoute><ProductManagerPage /></ProtectedRoute>} />
					<Route path="/categories" element={<ProtectedRoute><CategoriesPage /></ProtectedRoute>} />
					<Route path="/banners" element={<ProtectedRoute><BannersPage /></ProtectedRoute>} />
					<Route path="/purchases" element={<ProtectedRoute><PurchasesPage /></ProtectedRoute>} />
					<Route path="/repurchases" element={<ProtectedRoute><RepurchasesPage /></ProtectedRoute>} />
					<Route path="/withdrawals" element={<ProtectedRoute><WithdrawalsPage /></ProtectedRoute>} />
					<Route path="/deposits" element={<ProtectedRoute><DepositsPage /></ProtectedRoute>} />
					<Route path="/balance" element={<ProtectedRoute><BalancePage /></ProtectedRoute>} />
					<Route path="/points" element={<ProtectedRoute><PointsPage /></ProtectedRoute>} />
					<Route path="/admin-management" element={<ProtectedRoute><AdminManagementPage /></ProtectedRoute>} />
					<Route path="/invitation-codes" element={<ProtectedRoute><InvitationCodesPage /></ProtectedRoute>} />
					<Route path="/customer-care" element={<ProtectedRoute><CustomerCarePage /></ProtectedRoute>} />
					<Route path="/login-requests" element={<ProtectedRoute><LoginRequestsPage /></ProtectedRoute>} />
					<Route path="/transactions" element={<ProtectedRoute><TransactionsPage /></ProtectedRoute>} />
					<Route path="/audit-logs" element={<ProtectedRoute><AuditLogsPage /></ProtectedRoute>} />
					<Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
					<Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
					<Route path="*" element={<Navigate to="/dashboard" replace />} />
				</Routes>
			</Router>
		</AuthProvider>
	);
}

export default App;
