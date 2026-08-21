import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ShieldCheck } from 'lucide-react';

const LoginPage = () => {
	const { login, verifyAdminLogin } = useAuth();
	const navigate = useNavigate();
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');
	const [busy, setBusy] = useState(false);
	const [requestId, setRequestId] = useState('');
	const [code, setCode] = useState('');

	const submit = async (e) => {
		e.preventDefault();
		setBusy(true);
		setError('');
		try {
			const auth = await login(email.trim(), password);
			if (auth?.status === 'PENDING') {
				setRequestId(auth.requestId);
				return;
			}
			navigate('/dashboard');
		} catch {
			setError('Invalid credentials.');
		} finally {
			setBusy(false);
		}
	};

	const verify = async (e) => {
		e.preventDefault();
		setBusy(true);
		setError('');
		try {
			const auth = await verifyAdminLogin(requestId, code);
			navigate('/dashboard');
		} catch {
			setError('Invalid, expired, or not yet approved code.');
		} finally {
			setBusy(false);
		}
	};

	return (
		<div className="min-h-screen bg-[#fffaf7]">
			<div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
				<div className="mb-8 flex items-center gap-3">
					<span className="grid h-12 w-12 place-items-center rounded-xl brand-gradient text-xl font-black text-white">S</span>
					<div>
						<p className="text-xl font-extrabold">ShopMarket</p>
						<p className="text-xs text-muted-foreground">Admin Panel</p>
					</div>
				</div>

				{requestId ? (
					<form onSubmit={verify} className="space-y-4">
						<h1 className="text-2xl font-bold">Verify Access</h1>
						<div className="rounded-xl border border-border bg-white p-4">
							<div className="flex items-center gap-3">
								<ShieldCheck className="h-5 w-5 text-primary" />
								<p className="text-sm">Your login requires approval from the Main Admin. Enter the one-time code when it is generated.</p>
							</div>
						</div>
						<div className="grid gap-2">
							<label className="text-xs font-medium text-muted-foreground">2FA Code</label>
							<input inputMode="numeric" required value={code} onChange={(e) => setCode(e.target.value)}
								className="w-full rounded-xl border border-border bg-white px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
								placeholder="Enter 8-digit code" />
						</div>
						{error && <p className="text-xs font-medium text-destructive">{error}</p>}
						<button disabled={busy} type="submit"
							className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white transition active:scale-[0.98] disabled:opacity-60">
							{busy ? 'Verifying...' : 'Verify & Login'}
						</button>
					</form>
				) : (
					<form onSubmit={submit} className="space-y-4">
						<h1 className="text-2xl font-bold">Admin Login</h1>
						<p className="text-sm text-muted-foreground">Sign in to access the admin panel.</p>
						<div className="grid gap-2">
							<label className="text-xs font-medium text-muted-foreground">Email</label>
							<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
								className="w-full rounded-xl border border-border bg-white px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
								placeholder="admin@shopmarket.com" />
						</div>
						<div className="grid gap-2">
							<label className="text-xs font-medium text-muted-foreground">Password</label>
							<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)}
								className="w-full rounded-xl border border-border bg-white px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
								placeholder="••••••••" />
						</div>
						{error && <p className="text-xs font-medium text-destructive">{error}</p>}
						<button disabled={busy} type="submit"
							className="min-h-[48px] w-full rounded-xl brand-gradient text-sm font-bold text-white transition active:scale-[0.98] disabled:opacity-60">
							{busy ? 'Signing in...' : 'Sign In'}
						</button>
					</form>
				)}
			</div>
		</div>
	);
};

export default LoginPage;
