/// <reference path="../pb_data/types.d.ts" />

// Adds direct file-upload fields to hero_banners so admins can pick artwork
// files instead of pasting URLs. The imageDesktop/imageMobile text fields keep
// holding the render URL — when a file is uploaded through
// /api/admin/banners[...], the hooks derive and store
// "/api/files/hero_banners/{id}/{filename}" there automatically.
migrate(
    (app) => {
        const banners = app.findCollectionByNameOrId("hero_banners");
        if (!banners.fields.getByName("imageDesktopFile")) {
            banners.fields.add(new FileField({
                name: "imageDesktopFile",
                maxSelect: 1,
                maxSize: 10485760,
                mimeTypes: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
            }));
        }
        if (!banners.fields.getByName("imageMobileFile")) {
            banners.fields.add(new FileField({
                name: "imageMobileFile",
                maxSelect: 1,
                maxSize: 10485760,
                mimeTypes: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
            }));
        }
        app.save(banners);
        console.log("migrate 1789800000: hero_banners file fields ready");
    },
    (app) => {
        const banners = app.findCollectionByNameOrId("hero_banners");
        try { banners.fields.remove("imageDesktopFile"); } catch (e) { /* noop */ }
        try { banners.fields.remove("imageMobileFile"); } catch (e) { /* noop */ }
        app.save(banners);
    },
);
