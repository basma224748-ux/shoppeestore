/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const deposits = app.findCollectionByNameOrId("deposits");
        if (!deposits.fields.getByName("paymentId")) deposits.fields.add(new TextField({ name: "paymentId", max: 100, required: false }));
        if (!deposits.fields.getByName("pixQrCode")) deposits.fields.add(new TextField({ name: "pixQrCode", max: 200000, required: false }));
        if (!deposits.fields.getByName("pixCopyPaste")) deposits.fields.add(new TextField({ name: "pixCopyPaste", max: 2000, required: false }));
        app.save(deposits);
    },
    (app) => {
        const deposits = app.findCollectionByNameOrId("deposits");
        try { deposits.fields.remove("paymentId"); } catch(e) { /* noop */ }
        try { deposits.fields.remove("pixQrCode"); } catch(e) { /* noop */ }
        try { deposits.fields.remove("pixCopyPaste"); } catch(e) { /* noop */ }
        app.save(deposits);
    },
);