/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        users.indexes = [
            "CREATE UNIQUE INDEX idx_users_username_unique ON users (username)",
        ];
        app.save(users);
    },
    (app) => {
        void app;
    },
);
