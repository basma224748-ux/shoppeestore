/// <reference path="../pb_data/types.d.ts" />
migrate((app) => {
    const email = $os.getenv("PB_SUPERUSER_EMAIL") || "admin@shopmarket.com";
    const password = $os.getenv("PB_SUPERUSER_PASSWORD") || "Adm1nShop2026!";
    if (!email || !password) return;
    const superusers = app.findCollectionByNameOrId("_superusers")
    const record = new Record(superusers)
    record.set("email", email)
    record.set("password", password)
    record.set("passwordConfirm", password)
    app.save(record)
})
