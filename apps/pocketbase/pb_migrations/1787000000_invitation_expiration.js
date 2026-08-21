/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const invitations = app.findCollectionByNameOrId("invitations");

        // Add expiresAt field (datetime, nullable for backward compat)
        invitations.fields.add(
            new DateField({ name: "expiresAt" })
        );

        app.save(invitations);

        // Set 30-day expiration on all existing unused invitations
        const records = app.findRecordsByFilter("invitations", "used = false && expiresAt = ''");
        const now = Date.now();
        const thirtyDays = 30 * 24 * 60 * 60 * 1000;
        for (const rec of records) {
            rec.set("expiresAt", new Date(now + thirtyDays).toISOString());
            app.save(rec);
        }
    },
    (app) => {
        const invitations = app.findCollectionByNameOrId("invitations");
        const field = invitations.getField("expiresAt");
        if (field) {
            invitations.fields.remove(field);
            app.save(invitations);
        }
    }
);
