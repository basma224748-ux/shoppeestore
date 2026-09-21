import React from 'react';
import { Star } from 'lucide-react';

const Stars = ({ value = 0, className = 'h-3.5 w-3.5' }) => (
    <span className="inline-flex items-center gap-0.5" aria-label={`${Number(value).toFixed(1)} de 5`}>
        {[1, 2, 3, 4, 5].map((i) => (
            <Star
                key={i}
                className={`${className} ${i <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'fill-muted text-muted-foreground/30'}`}
            />
        ))}
    </span>
);

// Product reviews: aggregate header + most recent reviews (PB serializes `created` as ISO string).
const ReviewsSection = ({ reviews = [], rating }) => {
    const count = reviews.length;
    if (count === 0) return null;

    const avg = rating != null && Number(rating) > 0
        ? Number(rating)
        : reviews.reduce((s, r) => s + Number(r.rating || 0), 0) / count;

    return (
        <section className="border-t border-border pt-4" aria-label="Avaliações de clientes">
            <div className="flex items-center gap-2">
                <span className="text-xl font-extrabold">{avg.toFixed(1)}</span>
                <Stars value={avg} />
                <span className="text-xs text-muted-foreground">({count} avaliações)</span>
            </div>
            <ul className="mt-3 space-y-3">
                {reviews.slice(0, 5).map((r) => (
                    <li key={r.id} className="rounded-xl bg-muted/60 p-3">
                        <div className="flex items-center gap-2">
                            <Stars value={r.rating} />
                            <span className="truncate text-xs font-semibold">{r.name}</span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{r.text}</p>
                        <p className="mt-1 text-[10px] text-muted-foreground/70">
                            {new Date(r.created).toLocaleDateString('pt-BR')}
                        </p>
                    </li>
                ))}
            </ul>
            {count > 5 && (
                <p className="mt-2 text-[11px] text-muted-foreground">
                    Mostrando 5 de {count} avaliações
                </p>
            )}
        </section>
    );
};

export default ReviewsSection;
