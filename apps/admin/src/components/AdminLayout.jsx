import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
	LayoutDashboard, Users, Package, FolderTree, ShoppingCart, Archive, Landmark,
	ArrowDownToLine, WalletCards, Ticket, UserCog, MessageSquare, ShieldCheck, History,
	FileText, BarChart3, Settings, LogOut, Menu, X, Bell, ChevronRight, Store,
	KeyRound, Images,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import TemuLogo from '@/components/TemuLogo';

const NAV_ITEMS = [
	{ label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
	{ label: 'Clients', to: '/clients', icon: Users },
	{ label: 'Products', to: '/products', icon: Package },
	{ label: 'Product Manager', to: '/product-manager', icon: Package },
	{ label: 'Categories', to: '/categories', icon: FolderTree },
	{ label: 'Hero Banners', to: '/banners', icon: Images },
	{ label: 'Purchases', to: '/purchases', icon: ShoppingCart },
	{ label: 'Repurchases', to: '/repurchases', icon: Archive },
	{ label: 'Withdrawals', to: '/withdrawals', icon: Landmark },
	{ label: 'Deposits', to: '/deposits', icon: ArrowDownToLine },
	{ label: 'Balance', to: '/balance', icon: WalletCards },
	{ label: 'Points', to: '/points', icon: Ticket },
];

const ADMIN_ONLY_ITEMS = [
	{ label: 'Admin Management', to: '/admin-management', icon: UserCog },
	{ label: 'Invitation Codes', to: '/invitation-codes', icon: KeyRound },
	{ label: 'Customer Care', to: '/customer-care', icon: MessageSquare },
	{ label: 'Login Requests', to: '/login-requests', icon: ShieldCheck },
];

const BOTTOM_ITEMS = [
	{ label: 'Transaction History', to: '/transactions', icon: History },
	{ label: 'Audit Logs', to: '/audit-logs', icon: FileText },
	{ label: 'Reports', to: '/reports', icon: BarChart3 },
	{ label: 'Settings', to: '/settings', icon: Settings },
];

const AdminLayout = ({ children, pendingCount = 0, pendingWithdrawals = 0 }) => {
	const { user, logout, isMainAdmin } = useAuth();
	const { pathname } = useLocation();
	const navigate = useNavigate();
	const [mobileOpen, setMobileOpen] = useState(false);

	const navTo = (to) => { setMobileOpen(false); navigate(to); };

	const SidebarContent = () => (
		<div className="flex h-full flex-col">
			<div className="flex items-center gap-3 px-5 py-5">
				<TemuLogo size={40} />
				<div>
					<p className="font-extrabold tracking-tight">Temu</p>
					<p className="text-[11px] text-muted-foreground">Admin Panel</p>
				</div>
			</div>
			<div className="flex-1 overflow-y-auto px-3 py-2">
				<div className="space-y-0.5">
					{NAV_ITEMS.map(({ label, to, icon: Icon }) => (
						<button key={to} onClick={() => navTo(to)}
							className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition',
								pathname === to ? 'bg-primary/10 font-bold text-primary' : 'text-muted-foreground hover:bg-secondary')}>
							<Icon className="h-[18px] w-[18px]" />
							<span className="flex-1">{label}</span>
						</button>
					))}
				</div>
				{isMainAdmin && (
					<div className="mt-4">
						<p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Admin Only</p>
						<div className="space-y-0.5">
							{ADMIN_ONLY_ITEMS.map(({ label, to, icon: Icon }) => (
								<button key={to} onClick={() => navTo(to)}
									className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition',
										pathname === to ? 'bg-primary/10 font-bold text-primary' : 'text-muted-foreground hover:bg-secondary')}>
									<Icon className="h-[18px] w-[18px]" />
									<span className="flex-1">{label}</span>
									{to === '/login-requests' && pendingCount > 0 && (
										<span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-white">{pendingCount}</span>
									)}
								</button>
							))}
						</div>
					</div>
				)}
				<div className="mt-4">
					<p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">System</p>
					<div className="space-y-0.5">
						{BOTTOM_ITEMS.map(({ label, to, icon: Icon }) => (
							<button key={to} onClick={() => navTo(to)}
								className={cn('flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition',
									pathname === to ? 'bg-primary/10 font-bold text-primary' : 'text-muted-foreground hover:bg-secondary')}>
								<Icon className="h-[18px] w-[18px]" />
								<span className="flex-1">{label}</span>
							</button>
						))}
					</div>
				</div>
			</div>
			<div className="space-y-1 border-t border-border px-3 py-4">
				<button onClick={() => { logout(); navigate('/login'); }}
					className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-muted-foreground hover:bg-red-50 hover:text-red-600">
					<LogOut className="h-[18px] w-[18px]" /> Logout
				</button>
			</div>
		</div>
	);

	return (
		<div className="min-h-screen bg-[#fffaf7] text-foreground">
			{/* Mobile overlay */}
			<div className={cn('fixed inset-0 z-40 bg-foreground/20 transition lg:hidden', mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0')}
				onClick={() => setMobileOpen(false)} />

			{/* Sidebar */}
			<aside className={cn('fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-border bg-white transition-transform lg:translate-x-0',
				mobileOpen ? 'translate-x-0' : '-translate-x-full')}>
				<SidebarContent />
				<button className="absolute right-3 top-4 rounded-lg p-1.5 lg:hidden hover:bg-secondary" onClick={() => setMobileOpen(false)}>
					<X className="h-5 w-5" />
				</button>
			</aside>

			{/* Main content */}
			<div className="lg:pl-72">
				<header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-white/95 px-4 backdrop-blur sm:px-6">
					<button className="rounded-xl p-2 hover:bg-secondary lg:hidden" onClick={() => setMobileOpen(true)}>
						<Menu className="h-5 w-5" />
					</button>
					<div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
						<TemuLogo size={18} /> Temu <ChevronRight className="h-3 w-3" />
						<span className="font-semibold text-foreground">{pathname.split('/').pop()?.replace(/-/g, ' ') || 'Dashboard'}</span>
					</div>
					<div className="ml-auto flex items-center gap-3">
						<button className="relative grid h-9 w-9 place-items-center rounded-xl border border-border hover:bg-secondary">
							<Bell className="h-4 w-4" />
							{(pendingWithdrawals + pendingCount) > 0 && (
								<span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-primary" />
							)}
						</button>
						<div className="hidden text-right sm:block">
							<p className="text-xs font-bold">{user?.username || 'Admin'}</p>
							<p className="text-[10px] text-muted-foreground">{user?.role || 'ADMIN'}</p>
						</div>
						<span className="grid h-9 w-9 place-items-center rounded-full bg-primary font-bold text-white text-sm">
							{(user?.username || 'A').slice(0, 1).toUpperCase()}
						</span>
					</div>
				</header>
				<main className="mx-auto max-w-[1500px] p-4 sm:p-6 lg:p-8">
					{children}
				</main>
			</div>
		</div>
	);
};

export default AdminLayout;
