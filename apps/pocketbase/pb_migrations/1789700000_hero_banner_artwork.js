/// <reference path="../pb_data/types.d.ts" />

// Adds per-slide banner artwork to hero_banners so an admin can replace the
// built-in CSS banner with real imagery:
//   imageDesktop — wide slide (recommended 1920x500)
//   imageMobile  — tall slide (recommended 1080x600)
migrate(
    (app) => {
        const banners = app.findCollectionByNameOrId("hero_banners");
        if (!banners.fields.getByName("imageDesktop")) {
            banners.fields.add(new TextField({ name: "imageDesktop", max: 2000, required: false }));
        }
        if (!banners.fields.getByName("imageMobile")) {
            banners.fields.add(new TextField({ name: "imageMobile", max: 2000, required: false }));
        }
        app.save(banners);
        console.log("migrate 1789700000: hero_banners artwork fields ready");
    },
    (app) => {
        const banners = app.findCollectionByNameOrId("hero_banners");
        try { banners.fields.remove("imageDesktop"); } catch (e) { /* noop */ }
        try { banners.fields.remove("imageMobile"); } catch (e) { /* noop */ }
        app.save(banners);
    },
);
