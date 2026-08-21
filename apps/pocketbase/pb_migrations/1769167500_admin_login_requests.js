/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        const loginRequests = new Collection({
            type: "base",
            name: "admin_login_requests",
            listRule: "@request.auth.role = 'MAIN_ADMIN'",
            viewRule: "@request.auth.role = 'MAIN_ADMIN' || @request.auth.id = admin",
            createRule: "",
            updateRule: "@request.auth.role = 'MAIN_ADMIN'",
            deleteRule: "@request.auth.role = 'MAIN_ADMIN'",
            fields: [
                { name: "admin", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "requestId", type: "text", required: true, max: 80 },
                { name: "codeHash", type: "text", max: 200 },
                { name: "status", type: "select", maxSelect: 1, values: ["PENDING", "APPROVED", "REJECTED", "USED", "EXPIRED"] },
                { name: "expiresAt", type: "date" },
                { name: "attempts", type: "number" },
                { name: "device", type: "text", max: 500 },
                { name: "created", type: "autodate", onCreate: true },
            ],
            indexes: [
                "CREATE UNIQUE INDEX idx_admin_login_request_id ON admin_login_requests (requestId)",
            ],
        });
        app.save(loginRequests);
    },
    (app) => {
        try {
            app.delete(app.findCollectionByNameOrId("admin_login_requests"));
        } catch (e) {
            void e;
        }
    },
);
