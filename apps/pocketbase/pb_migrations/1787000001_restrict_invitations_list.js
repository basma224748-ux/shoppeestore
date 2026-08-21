/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const invitations = app.findCollectionByNameOrId("invitations");
        // Restrict listRule so unauthenticated users cannot enumerate codes
        invitations.listRule = "@request.auth.id != ''";
        invitations.viewRule = "@request.auth.id != ''";
        app.save(invitations);
    },
    (app) => {
        const invitations = app.findCollectionByNameOrId("invitations");
        invitations.listRule = "";
        invitations.viewRule = "";
        app.save(invitations);
    }
);
