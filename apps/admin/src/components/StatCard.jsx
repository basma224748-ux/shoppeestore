import React from 'react';
import { cn } from '@/lib/utils';

const StatCard = ({ label, value, icon: Icon, trend, className }) => (
	<div className={cn('rounded-2xl border border-border bg-white p-4 shadow-sm transition hover:shadow-md', className)}>
		<div className="flex items-start justify-between">
			<div className="min-w-0 flex-1">
				<p className="text-xs font-medium text-muted-foreground">{label}</p>
				<p className="mt-1 text-xl font-extrabold text-foreground truncate">{value}</p>
			</div>
			{Icon && (
				<div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
					<Icon className="h-5 w-5" />
				</div>
			)}
		</div>
		{trend && <p className="mt-2 text-xs text-muted-foreground">{trend}</p>}
	</div>
);

export default StatCard;
