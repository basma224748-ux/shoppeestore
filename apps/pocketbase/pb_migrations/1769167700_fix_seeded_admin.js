/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const admin = app.findFirstRecordByData("users", "email", "admin@shopmarket.com");
        if (!admin) {
            return;
        }
        admin.set("isAdmin", true);
        admin.set("role", "MAIN_ADMIN");
        admin.set("active", true);
        app.save(admin);
    },
    (app) => {
        void app;
    },
);
