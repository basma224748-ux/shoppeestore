import React, { useState } from 'react';
import pb from '@/lib/pocketbaseClient';

// Resolve API-relative paths (e.g. "/api/files/...") against the PocketBase
// base URL so stored image URLs work in any environment without hardcoding.
const resolveSrc = (src) => (typeof src === 'string' && src.startsWith('/api/') ? pb.baseUrl + src : src);

const ProductImage = ({ src, alt = '', className = '' }) => {
    const [failed, setFailed] = useState(false);
    const resolved = resolveSrc(src);

    if (failed || !resolved) {
        return (
            <div className={`grid place-items-center bg-muted ${className}`} role="img" aria-label={alt || 'Produto'}>
                <span className="text-3xl font-extrabold text-primary/25">{(alt || 'S').trim().slice(0, 1).toUpperCase()}</span>
            </div>
        );
    }

    return (
        <img
            src={resolved}
            alt={alt}
            className={className}
            loading="lazy"
            onError={() => setFailed(true)}
        />
    );
};

export default ProductImage;