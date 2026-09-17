import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import pb from '@/lib/pocketbaseClient';
import TemuLogo from '@/components/TemuLogo';
import ProductImage from '@/components/ProductImage';

// Resolve API-relative paths (e.g. "/api/files/...") against the PocketBase
// base URL; other paths stay relative to the storefront origin.
const resolveSrc = (src) => (typeof src === 'string' && src.startsWith('/api/') ? pb.baseUrl + src : src || '');

const BrushStroke = () => (
    <svg
        viewBox="0 0 300 170"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
    >
        <path
            d="M14 44 C6 28 24 14 46 14 C64 5 100 3 138 5 C180 0 230 5 262 14 C288 21 298 34 293 51 C290 68 296 88 293 104 C290 124 285 138 258 145 C226 154 172 154 126 151 C88 149 44 147 24 136 C7 126 5 104 9 81 C11 66 7 56 14 44 Z"
            fill="#000000"
        />
        <path d="M0 62 L16 67 L0 76 Z" fill="#000000" />
        <path d="M300 58 L284 63 L300 72 Z" fill="#000000" />
        <path d="M2 96 L18 100 L3 108 Z" fill="#000000" opacity="0.85" />
        <path d="M300 104 L286 108 L299 116 Z" fill="#000000" opacity="0.85" />
    </svg>
);

// Full-bleed admin artwork (desktop 1920x500 / mobile 1080x600). Reports load
// failure upward so the parent re-renders the slide as the CSS banner.
const ArtworkSlide = ({ slide, onFail }) => {
    const desktop = resolveSrc(slide.imageDesktop);
    const mobile = resolveSrc(slide.imageMobile) || desktop;
    return (
        <a href="#deals" aria-label={slide.title} className="block">
            <picture>
                {desktop && <source media="(min-width: 768px)" srcSet={desktop} width="1920" height="500" />}
                <img
                    src={mobile || desktop}
                    alt={slide.title}
                    className="block h-auto w-full"
                    onError={onFail}
                />
            </picture>
        </a>
    );
};

const HeroBanner = ({ slides = [], slide = 0, setSlide, products = [] }) => {
    // Slides whose artwork failed to load degrade to the CSS banner. Tracked in
    // the parent (keyed by slide id) because the fallback switches the branch.
    const [artFailed, setArtFailed] = useState({});

    if (slides.length === 0) return null;
    const current = slides[Math.min(slide, slides.length - 1)];

    // Rotate the collage per slide so each slide shows fresh products.
    const collage = products.length
        ? [...products.slice(slide * 2), ...products.slice(0, slide * 2)].slice(0, 4)
        : [];

    const go = (delta) => setSlide((s) => (s + delta + slides.length) % slides.length);

    // Slides with admin artwork render the image itself (the artwork already
    // carries headline/CTA); everything else uses the built-in CSS banner.
    const hasArt = !!(current.imageDesktop || current.imageMobile) && !artFailed[current.id];

    return (
        <section className="relative mx-3 mt-3 overflow-hidden rounded-2xl brand-gradient shadow-lg sm:mx-4">
            {hasArt ? (
                <ArtworkSlide
                    key={current.id || slide}
                    slide={current}
                    onFail={() => setArtFailed((f) => ({ ...f, [current.id]: true }))}
                />
            ) : (
                <>
                    {/* background highlights */}
                    <div
                        className="pointer-events-none absolute inset-0"
                        style={{
                            background:
                                'radial-gradient(115% 135% at 88% 6%, rgba(255,255,255,0.20), transparent 55%), radial-gradient(95% 125% at 8% 108%, rgba(255,255,255,0.12), transparent 60%)',
                        }}
                    />
                    <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-white/10 blur-3xl" />
                    <div className="pointer-events-none absolute -bottom-28 left-10 h-56 w-56 rounded-full bg-black/10 blur-3xl" />

                    <div className="relative flex flex-col items-center gap-4 px-5 pb-9 pt-6 text-center md:grid md:grid-cols-[minmax(0,1.05fr)_auto_minmax(0,1fr)] md:grid-rows-[auto_auto_auto] md:items-center md:gap-x-6 md:gap-y-1 md:px-10 md:pb-11 md:pt-9 md:text-left">
                        {/* lockup + headline (top row on desktop) */}
                        <div className="order-1 flex flex-col items-center md:col-start-1 md:row-start-1 md:items-start md:self-end">
                            <div className="flex items-center gap-3">
                                <TemuLogo size={42} />
                                <span className="text-3xl font-black leading-none tracking-tight text-white md:text-4xl">TEMU</span>
                            </div>
                            <h1 className="mt-3 text-2xl font-extrabold leading-tight text-white drop-shadow-sm md:text-[28px] lg:text-[32px]">
                                {current.title}
                            </h1>
                        </div>

                        {/* 90% OFF brush badge (middle column on desktop) */}
                        <div className="order-2 flex justify-center md:col-start-2 md:row-span-3 md:row-start-1 md:self-center">
                            <div className="relative -rotate-2 px-9 py-4 md:px-12 md:py-6">
                                <BrushStroke />
                                <div className="relative z-10 flex flex-col items-center leading-none">
                                    <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white md:text-xs">
                                        Até
                                    </span>
                                    <span className="text-5xl font-black leading-[0.85] text-amber-300 sm:text-6xl md:text-[68px] lg:text-[76px]">
                                        {current.off}
                                    </span>
                                    <span className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white md:text-xs">
                                        off
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* CTA */}
                        <a
                            href="#deals"
                            className="order-3 inline-flex items-center gap-1.5 rounded-full bg-black px-5 py-2.5 text-sm font-bold text-white transition active:scale-95 hover:bg-black/85 md:col-start-1 md:row-start-3 md:mt-3 md:justify-self-start"
                        >
                            Comprar agora <ArrowRight className="h-4 w-4" />
                        </a>

                        {/* subtitle (last line on mobile) */}
                        <p className="order-4 text-xs font-medium text-white/90 md:col-start-1 md:row-start-2 md:mt-1 md:text-sm">
                            {current.subtitle}
                        </p>

                        {/* product collage (right column on desktop) */}
                        {collage.length > 0 && (
                            <div className="order-5 flex justify-center md:col-start-3 md:row-span-3 md:row-start-1 md:justify-self-end md:self-center">
                                <div className="grid grid-cols-4 items-end gap-2 md:grid-cols-2 md:gap-3">
                                    {collage.map((p, i) => (
                                        <Link
                                            key={p.id}
                                            to={`/product/${p.id}`}
                                            aria-label={p.title}
                                            className="block transition duration-300 hover:-translate-y-1"
                                            style={{ transform: `rotate(${i % 2 === 0 ? -4 : 4}deg)` }}
                                        >
                                            <ProductImage
                                                src={p.image}
                                                alt={p.title}
                                                className="h-16 w-16 rounded-xl border border-white/70 object-cover shadow-lg md:h-24 md:w-24 lg:h-28 lg:w-28"
                                            />
                                        </Link>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* arrows */}
            <button
                onClick={() => go(-1)}
                aria-label="Oferta anterior"
                className="absolute left-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/25 text-white backdrop-blur transition hover:bg-white/40 sm:grid"
            >
                <ChevronLeft className="h-5 w-5" />
            </button>
            <button
                onClick={() => go(1)}
                aria-label="Próxima oferta"
                className="absolute right-3 top-1/2 hidden h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/25 text-white backdrop-blur transition hover:bg-white/40 sm:grid"
            >
                <ChevronRight className="h-5 w-5" />
            </button>

            {/* dots */}
            <div className={`absolute left-1/2 flex -translate-x-1/2 gap-1.5 ${hasArt ? 'bottom-2' : 'bottom-3'}`}>
                {slides.map((s, i) => (
                    <button
                        key={s.id || `${s.off}-${i}`}
                        onClick={() => setSlide(i)}
                        aria-label={`Ir para oferta ${i + 1}`}
                        className={`h-1.5 rounded-full transition-all ${i === slide ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
                    />
                ))}
            </div>
        </section>
    );
};

export default HeroBanner;
