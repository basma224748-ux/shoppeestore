/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
    try {
        const existing = app.findAllRecords("_superusers");
        if (existing.length > 0) return;
    } catch(ex) { /* first run, no superusers yet */ }
    const superusers = app.findCollectionByNameOrId("_superusers");
    const record = new Record(superusers);
    record.set("email", "admin@shopmarket.com");
    record.set("password", "Adm1nShop2026!");
    record.set("passwordConfirm", "Adm1nShop2026!");
    record.set("verified", true);
    app.save(record);
})
