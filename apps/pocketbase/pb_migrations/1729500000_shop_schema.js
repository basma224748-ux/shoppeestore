/// <reference path="../pb_data/types.d.ts" />

migrate(
    (app) => {
        const users = app.findCollectionByNameOrId("users");
        users.fields.add(
            new TextField({ name: "username", max: 60 }),
            new NumberField({ name: "balance" }),
            new NumberField({ name: "points" }),
            new BoolField({ name: "isAdmin" }),
            new TextField({ name: "telegram", max: 200 }),
            new TextField({ name: "payPassword", max: 100 }),
            new TextField({ name: "inviteCode", max: 40 }),
        );
        users.createRule = "";
        users.listRule = "@request.auth.id != '' && (@request.auth.id = id || @request.auth.isAdmin = true)";
        users.viewRule = "@request.auth.id != '' && (@request.auth.id = id || @request.auth.isAdmin = true)";
        users.updateRule = "@request.auth.id != '' && (@request.auth.id = id || @request.auth.isAdmin = true)";
        app.save(users);

        const categories = new Collection({
            type: "base",
            name: "categories",
            listRule: "",
            viewRule: "",
            createRule: "@request.auth.isAdmin = true",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "name", type: "text", required: true, max: 80 },
                { name: "icon", type: "text", max: 40 },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(categories);

        const products = new Collection({
            type: "base",
            name: "products",
            listRule: "",
            viewRule: "",
            createRule: "@request.auth.isAdmin = true",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "title", type: "text", required: true, max: 300 },
                { name: "description", type: "text", max: 3000 },
                { name: "price", type: "number" },
                { name: "originalPrice", type: "number" },
                { name: "image", type: "text", max: 500 },
                { name: "category", type: "relation", maxSelect: 1, collectionId: categories.id, cascadeDelete: false },
                { name: "active", type: "bool" },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(products);

        const orders = new Collection({
            type: "base",
            name: "orders",
            listRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            viewRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            createRule: "@request.auth.id != ''",
            updateRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "owner", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "product", type: "relation", maxSelect: 1, collectionId: products.id, cascadeDelete: false },
                { name: "titleSnapshot", type: "text", max: 300 },
                { name: "imageSnapshot", type: "text", max: 500 },
                { name: "qty", type: "number" },
                { name: "total", type: "number" },
                { name: "status", type: "select", maxSelect: 1, values: ["pending", "complete", "pickup", "repurchased"] },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(orders);

        const withdrawals = new Collection({
            type: "base",
            name: "withdrawals",
            listRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            viewRule: "@request.auth.id != '' && (@request.auth.id = owner || @request.auth.isAdmin = true)",
            createRule: "@request.auth.id != ''",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "owner", type: "relation", required: true, maxSelect: 1, collectionId: users.id, cascadeDelete: true },
                { name: "fullName", type: "text", max: 120 },
                { name: "pixKey", type: "text", max: 200 },
                { name: "amount", type: "number" },
                { name: "status", type: "select", maxSelect: 1, values: ["pending", "approved", "rejected"] },
                { name: "created", type: "autodate", onCreate: true },
            ],
        });
        app.save(withdrawals);

        const invitations = new Collection({
            type: "base",
            name: "invitations",
            listRule: "",
            viewRule: "",
            createRule: "@request.auth.isAdmin = true",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: "@request.auth.isAdmin = true",
            fields: [
                { name: "code", type: "text", required: true, max: 40 },
                { name: "used", type: "bool" },
                { name: "created", type: "autodate", onCreate: true },
            ],
            indexes: ["CREATE UNIQUE INDEX idx_invitations_code ON invitations (code)"],
        });
        app.save(invitations);

        const settings = new Collection({
            type: "base",
            name: "store_settings",
            listRule: "",
            viewRule: "",
            createRule: "@request.auth.isAdmin = true",
            updateRule: "@request.auth.isAdmin = true",
            deleteRule: null,
            fields: [
                { name: "storeName", type: "text", max: 80 },
                { name: "currency", type: "text", max: 10 },
                { name: "walletEnabled", type: "bool" },
                { name: "supportLink", type: "text", max: 200 },
            ],
        });
        app.save(settings);

        // seed
        const invite = new Record(invitations);
        invite.set("code", "SHOPE2026");
        app.save(invite);

        const setting = new Record(settings);
        setting.set("storeName", "Shopee");
        setting.set("currency", "R$");
        setting.set("walletEnabled", true);
        setting.set("supportLink", "https://t.me/support");
        app.save(setting);

        const admin = new Record(users);
        admin.set("email", "admin@shopmarket.com");
        admin.set("password", "Adm1nShop2026!");
        admin.set("passwordConfirm", "Adm1nShop2026!");
        admin.set("verified", true);
        admin.set("username", "admin");
        admin.set("isAdmin", true);
        admin.set("balance", 0);
        admin.set("points", 0);
        app.save(admin);

        const catData = [
            ["Eletrônicos", "Laptop"],
            ["Casa", "Home"],
            ["Moda", "Shirt"],
            ["Automotivo", "Car"],
            ["Beleza", "Sparkles"],
        ];
        const catIds = {};
        catData.forEach(([name, icon]) => {
            const c = new Record(categories);
            c.set("name", name);
            c.set("icon", icon);
            app.save(c);
            catIds[name] = c.id;
        });

        const prodData = [
            ["Logitech Webcam Brio 101 Full HD 1080p para reuniões e streaming", 580, 590, "https://images.hostinger.com/7e413cb6-3486-452b-9f4e-f9dad2cdbefb.png", "Eletrônicos"],
            ["Rádio Android 13.0 para Toyota 4Runner 12.3 polegadas IPS Bluetooth 5.0", 425, 591.8, "https://images.hostinger.com/2cbbf7e9-542e-4f83-a7cd-b7b98edf9fbc.png", "Automotivo"],
            ["Cadeira de rodas de transporte leve e dobrável de 11 kg para viagem", 1225, 1500.71, "https://images.hostinger.com/8fae8c39-8de9-4cc6-be63-2c8e2e805ea5.png", "Casa"],
            ["Clarks Bolsa Oxford estampa floral", 530, 914.38, "https://images.hostinger.com/5f6ae757-d1c6-41b1-b551-db725b3ec194.png", "Moda"],
            ["Fone de ouvido sem fio over-ear com cancelamento de ruído", 349, 499.9, "https://images.hostinger.com/00915784-62b2-453f-a683-2dabcacc165e.png", "Eletrônicos"],
            ["Holikme Conjunto de 30 acessórios de polimento e escova de broca", 65, 100.72, "https://images.hostinger.com/84cb8914-8f5b-46f1-b9ae-471802ecbce6.png", "Automotivo"],
        ];
        prodData.forEach(([title, price, original, image, cat]) => {
            const p = new Record(products);
            p.set("title", title);
            p.set("description", "Produto original com garantia, envio rápido para todo o Brasil. Qualidade premium selecionada pela nossa equipe.");
            p.set("price", price);
            p.set("originalPrice", original);
            p.set("image", image);
            p.set("category", catIds[cat]);
            p.set("active", true);
            app.save(p);
        });
    },
    (app) => {
        ["store_settings", "invitations", "withdrawals", "orders", "products", "categories"].forEach((n) => {
            try {
                app.delete(app.findCollectionByNameOrId(n));
            } catch (e) {
                void e;
            }
        });
    },
);
