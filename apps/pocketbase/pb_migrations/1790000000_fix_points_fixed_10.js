/// <reference path="../pb_data/types.d.ts" />

// Points are fixed at 10 for every account.
// One-time normalization: any account whose points drifted (referral bonus,
// purchase rewards, manual admin adjustments) is brought back to 10.
migrate(
    (app) => {
        const users = app.findRecordsByFilter("users", "", "", 50000, 0);
        for (const user of users) {
            if (!user) continue;
            if (Number(user.get("points")) !== 10) {
                user.set("points", 10);
                app.saveNoValidate(user);
            }
        }
    },
    (app) => {
        // Down: the previous point values are not recoverable.
    },
);
