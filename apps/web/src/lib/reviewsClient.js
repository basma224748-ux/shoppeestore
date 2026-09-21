import pb from '@/lib/pocketbaseClient';

const trimSlash = (s) => String(s || '').replace(/\/+$/, '');

// GET /api/reviews/:idOrSlug -> { items, totalItems, rating, reviewsCount }
export async function fetchReviews(idOrSlug) {
    if (!idOrSlug) return { items: [] };
    try {
        const res = await fetch(`${trimSlash(pb.baseUrl)}/api/reviews/${encodeURIComponent(idOrSlug)}`);
        if (!res.ok) return { items: [] };
        const data = await res.json();
        return { items: data.items || [], rating: data.rating, reviewsCount: data.reviewsCount };
    } catch {
        return { items: [] };
    }
}
