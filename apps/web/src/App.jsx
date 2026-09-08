import React from 'react';
import { Route, Routes, BrowserRouter as Router } from 'react-router-dom';
import ScrollToTop from './components/ScrollToTop';
import { AuthProvider } from '@/contexts/AuthContext';
import { FavoritesProvider } from '@/contexts/FavoritesContext';
import { CartProvider } from '@/contexts/CartContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import { Toaster } from '@/components/ui/toaster';
import HomePage from '@/pages/HomePage';
import FavoritesPage from '@/pages/FavoritesPage';
import LoginPage from '@/pages/LoginPage';
import RegisterPage from '@/pages/RegisterPage';
import ProductPage from '@/pages/ProductPage';
import CartPage from '@/pages/CartPage';
import CheckoutPage from '@/pages/CheckoutPage';
import OrdersPage from '@/pages/OrdersPage';
import ProfilePage from '@/pages/ProfilePage';
import DashboardPage from '@/pages/DashboardPage';
import PurchasesPage from '@/pages/PurchasesPage';
import RepurchasesPage from '@/pages/RepurchasesPage';
import WithdrawalsPage from '@/pages/WithdrawalsPage';
import DepositsPage from '@/pages/DepositsPage';
import TransactionHistoryPage from '@/pages/TransactionHistoryPage';
import CustomerCarePage from '@/pages/CustomerCarePage';
import CalculatorPage from '@/pages/CalculatorPage';
import AdminRedirect from '@/components/AdminRedirect';
import AdminGate from '@/components/AdminGate';

class AppErrorBoundary extends React.Component {
    state = { hasError: false };

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch(error) {
        console.error('Application rendering error', error);
    }

    render() {
        if (!this.state.hasError) return this.props.children;
        return (
            <div className="grid min-h-[100dvh] place-items-center bg-muted p-6">
                <div className="w-full max-w-sm rounded-2xl border border-border bg-background p-6 text-center shadow-sm">
                    <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-primary text-white font-black text-lg">!</div>
                    <h1 className="mt-4 text-lg font-bold">Something went wrong</h1>
                    <p className="mt-2 text-sm text-muted-foreground">A temporary error occurred. Please try again.</p>
                    <button type="button" onClick={() => window.location.reload()} className="mt-5 min-h-11 w-full rounded-xl brand-gradient text-sm font-bold text-white">Try again</button>
                </div>
            </div>
        );
    }
}

function App() {
    return (
        <AppErrorBoundary>
            <AuthProvider>
                <FavoritesProvider>
                <CartProvider>
                    <Router>
                    <ScrollToTop />
                    <Routes>
                        <Route path="/" element={<HomePage />} />
                        <Route path="/login" element={<LoginPage />} />
                        <Route path="/register" element={<RegisterPage />} />
                        <Route path="/product/:id" element={<ProductPage />} />
                        <Route path="/cart" element={<CartPage />} />
                        <Route
                            path="/favorites"
                            element={
                                <ProtectedRoute>
                                    <FavoritesPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/checkout"
                            element={
                                <ProtectedRoute>
                                    <CheckoutPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/orders"
                            element={
                                <ProtectedRoute>
                                    <OrdersPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/profile"
                            element={
                                <ProtectedRoute>
                                    <ProfilePage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/dashboard"
                            element={
                                <ProtectedRoute>
                                    <DashboardPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/admin"
                            element={
                                <ProtectedRoute>
                                    <AdminRedirect />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/store-admin"
                            element={
                                <ProtectedRoute>
                                    <AdminGate />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/purchases"
                            element={
                                <ProtectedRoute>
                                    <PurchasesPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/repurchases"
                            element={
                                <ProtectedRoute>
                                    <RepurchasesPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/withdrawals"
                            element={
                                <ProtectedRoute>
                                    <WithdrawalsPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/deposits"
                            element={
                                <ProtectedRoute>
                                    <DepositsPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/transaction-history"
                            element={
                                <ProtectedRoute>
                                    <TransactionHistoryPage />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/customer-care"
                            element={
                                <ProtectedRoute>
                                    <CustomerCarePage />
                                </ProtectedRoute>
                            }
                        />
                        <Route path="/calculator" element={<CalculatorPage />} />
                    </Routes>
                    <Toaster />
                    </Router>
                </CartProvider>
                </FavoritesProvider>
            </AuthProvider>
        </AppErrorBoundary>
    );
}

export default App;
