/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        // Idempotent: skip if a partially-applied earlier deploy already created it.
        let banners = null;
        try { banners = app.findCollectionByNameOrId("hero_banners"); } catch (e) { banners = null; }

        if (!banners) {
            banners = new Collection({
                type: "base",
                name: "hero_banners",
                // Read/write happen through /api/banners and /api/admin/banners.
                listRule: null,
                viewRule: null,
                createRule: null,
                updateRule: null,
                deleteRule: null,
                fields: [
                    { name: "offer", type: "text", max: 12, required: true },
                    { name: "title", type: "text", max: 160, required: true },
                    { name: "subtitle", type: "text", max: 200 },
                    { name: "sortOrder", type: "number" },
                    { name: "active", type: "bool" },
                    { name: "created", type: "autodate", onCreate: true },
                    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
                ],
            });
            app.save(banners);
            console.log("migrate 1789600000: hero_banners collection created");
        }

        // Seed the slides the storefront shipped with, so the hero looks the same
        // until an admin edits them.
        let existing = [];
        try { existing = app.findRecordsByFilter("hero_banners", "", "", 1); } catch (e) { existing = []; }
        if (existing.length > 0) {
            console.log("migrate 1789600000: hero_banners already has rows, skipping seed");
            return;
        }

        const collection = app.findCollectionByNameOrId("hero_banners");
        const seed = [
            { offer: "90%", title: "Compre inteligente, viva melhor", subtitle: "Ofertas incríveis · Alta qualidade · Envio global", sortOrder: 1 },
            { offer: "70%", title: "Ofertas do dia com preço de atacado", subtitle: "Milhares de produtos novos todos os dias", sortOrder: 2 },
            { offer: "50%", title: "Frete grátis em itens selecionados", subtitle: "Entrega rápida para todo o Brasil", sortOrder: 3 },
        ];
        seed.forEach((s) => {
            const rec = new Record(collection);
            rec.set("offer", s.offer);
            rec.set("title", s.title);
            rec.set("subtitle", s.subtitle);
            rec.set("sortOrder", s.sortOrder);
            rec.set("active", true);
            app.save(rec);
        });
        console.log("migrate 1789600000: seeded " + seed.length + " hero banners");
    },
    (app) => {
        try { app.delete(app.findCollectionByNameOrId("hero_banners")); } catch (e) { void e; }
    },
);
