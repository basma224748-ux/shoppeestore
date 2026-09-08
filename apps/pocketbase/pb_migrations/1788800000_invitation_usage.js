/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const invitations = app.findCollectionByNameOrId("invitations");
        if (!invitations.fields.getByName("usedBy")) invitations.fields.add(new TextField({ name: "usedBy", max: 100, required: false }));
        if (!invitations.fields.getByName("usedAt")) invitations.fields.add(new DateField({ name: "usedAt" }));
        app.save(invitations);
    },
    (app) => {
        const invitations = app.findCollectionByNameOrId("invitations");
        try { invitations.fields.remove("usedBy"); } catch(e) { /* noop */ }
        try { invitations.fields.remove("usedAt"); } catch(e) { /* noop */ }
        app.save(invitations);
    },
);