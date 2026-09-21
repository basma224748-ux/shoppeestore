/// <reference path="../pb_data/types.d.ts" />
// Product reviews: public read endpoint + admin seeding of realistic reviews
// (4.7-4.8 average) and a starter catalog of ~100 TEMU-style products.
// NOTE: PocketBase's JSVM gives each registered handler its own scope, so all
// helpers/pools live INSIDE the handlers (top-level vars are not visible there).

// ─── Public: reviews for one product (by id or slug) ───
routerAdd("GET", "/api/reviews/{idOrSlug}", function (e) {
    var key = String(e.request.pathValue("idOrSlug") || "");
    if (!key) throw new BadRequestError("Product id required");

    var product = null;
    try { product = $app.findRecordById("products", key); } catch (ex) { /* try slug */ }
    if (!product) {
        try { product = $app.findFirstRecordByFilter("products", "slug = {:s}", { s: key }); } catch (ex) { /* noop */ }
    }
    if (!product || !product.getBool("active")) throw new NotFoundError("Product not found");

    var records = $app.findRecordsByFilter("product_reviews", "product = {:pid}", "-created", 200, 0, { pid: product.id });
    var items = records.map(function (r) {
        return {
            id: r.id, product: r.getString("product"), name: r.getString("name"),
            rating: r.getFloat("rating"), text: r.getString("text"),
            verified: r.getBool("verified"), created: r.getString("created"),
        };
    });
    return e.json(200, {
        items: items,
        totalItems: items.length,
        rating: product.getFloat("rating"),
        reviewsCount: product.getInt("reviewsCount"),
    });
});

// ─── Admin: seed 100-150 reviews per product (skips products that already have reviews) ───
routerAdd("POST", "/api/admin/seed-reviews", function (e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");
    var body = e.requestInfo().body || {};
    var perProduct = Number(body.perProduct || 0);
    if (!(perProduct > 0)) perProduct = 100 + Math.floor(Math.random() * 51); // 100-150

    var FIRST_NAMES = ["Ana", "Bruna", "Carla", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Juliana", "Larissa", "Mariana", "Natália", "Olívia", "Paola", "Rafaela", "Sofia", "Tatiana", "Vanessa", "Yasmin", "Beatriz", "Camila", "Aline", "Letícia", "Amanda", "Bianca", "Carolina", "Cristina", "Elaine", "Fábia", "Gisele", "Ivone", "Joana", "Kelly", "Luciana", "Michelle", "Nadia", "Priscila", "Simone", "Tainá", "Valéria", "Carlos", "Ricardo", "Fernando", "Gustavo", "Leonardo", "Marcelo", "Rafael", "Thiago", "Bruno", "Diego", "Eduardo", "Felipe", "João", "Lucas", "Matheus", "Pedro", "Vitor", "André", "Caio", "Danilo", "Everton", "Fábio", "Igor", "Jonas", "Kevin", "Paulo", "Rodrigo", "Samuel", "Tiago", "Wagner", "Alexandre", "César"];
    var LAST_NAMES = ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Costa", "Almeida", "Ferreira", "Rodrigues", "Gomes", "Martins", "Araújo", "Barbosa", "Ribeiro", "Carvalho", "Lima", "Melo", "Nunes", "Moraes", "Cunha", "Pinto", "Moreira", "Teixeira", "Correia", "Machado", "Cardoso", "Ramos", "Rocha", "Fonseca", "Freitas", "Cavalcanti", "Bezerra", "Duarte", "Campos", "Vieira", "Matos", "Serra", "Peixoto"];

    var TEXTS_5 = ["Chegou antes do prazo, embalagem perfeita e qualidade surpreendente pelo preço. Recomendo demais!", "Produto excelente, exatamente como no anúncio. Já é a segunda vez que compro aqui e nunca me decepcionaram.", "Qualidade muito boa, material resistente e acabamento caprichado. Vale cada centavo!", "Superou minhas expectativas. Entrega rápida, vendedor atencioso e produto de primeira.", "Melhor compra que fiz esse ano! Uso todos os dias e continua como novo.", "Adorei! Veio certinho, bem embalado e a qualidade é impressionante para o preço.", "Recomendo a todos. Produto original, entrega rápida e preço imbatível.", "Muito satisfeito! A qualidade é melhor do que eu esperava, com certeza voltarei a comprar.", "Chegou rapidinho e é perfeito. Minha família toda acabou pedindo um também!", "Excelente custo-benefício. Testei bastante e não tenho nada a reclamar."];
    var TEXTS_4 = ["Muito bom pelo preço. Só demorou um pouco mais que o esperado para chegar.", "Produto bom e funcional. A embalagem veio um pouco amassada, mas nada que comprometa.", "Gostei da qualidade, atende bem o dia a dia. Recomendo com pequenas ressalvas.", "Boa compra no geral. Poderia vir com manual melhor, mas o produto entrega o prometido.", "Qualidade agradável, cor fiel à foto. Só achei o material um pouco mais simples do que imaginava.", "Cumpre o que promete. Não é premium, mas pelo valor pago está ótimo."];
    var TEXTS_3 = ["Produto ok, faz o básico. Esperava um pouco mais pela descrição.", "Razoável. Serve, mas notei detalhes de acabamento que poderiam ser melhores.", "Mediano: funciona, porém a entrega atrasou e a embalagem deixou a desejar."];
    var TEXTS_2 = ["Não foi exatamente o que esperava. O material parece frágil, apesar de entregar rápido.", "Decepcionou um pouco. Tive que ajustar algumas coisas para funcionar direito."];
    var TEXTS_1 = ["Veio com defeito e precisei acionar o suporte. Esperava mais cuidado com o envio."];

    // Weighted rating draw tuned so per-product averages land at ~4.7
    var RATING_ROLL = [1, 2, 3, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 4, 4, 4, 4, 4, 4, 3];
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function reviewTextFor(rating) {
        if (rating >= 5) return pick(TEXTS_5);
        if (rating >= 4) return pick(TEXTS_4);
        if (rating >= 3) return pick(TEXTS_3);
        if (rating >= 2) return pick(TEXTS_2);
        return pick(TEXTS_1);
    }

    var collection = $app.findCollectionByNameOrId("product_reviews");
    var products = $app.findRecordsByFilter("products", "active = true", "", 1000);
    var seededProducts = 0;
    var totalReviews = 0;
    var ratingSum = 0;

    products.forEach(function (p) {
        var existing = 0;
        try {
            existing = $app.findRecordsByFilter("product_reviews", "product = {:pid}", "", 1, 0, { pid: p.id }).length;
        } catch (ex) { /* noop */ }
        if (existing > 0) return;

        var used = {};
        var sum = 0;
        var n = 0;
        for (var i = 0; i < perProduct; i++) {
            var name = pick(FIRST_NAMES) + " " + pick(LAST_NAMES) + " " + String.fromCharCode(65 + Math.floor(Math.random() * 26)) + ".";
            if (used[name]) continue;
            used[name] = true;

            var rating = Number(RATING_ROLL[Math.floor(Math.random() * RATING_ROLL.length)]);
            var review = new Record(collection);
            review.set("product", p.id);
            review.set("name", name);
            review.set("rating", rating);
            review.set("text", reviewTextFor(rating));
            review.set("verified", Math.random() < 0.85);
            $app.saveNoValidate(review);
            sum += rating;
            n++;
        }
        // Nudge towards the 4.7-4.8 storefront promise
        if (n > 0) {
            var avg = sum / n;
            var guard = 0;
            while (avg < 4.7 && guard < n) { sum += 1; avg = sum / n; guard++; }
            var finalRating = Math.round((sum / n) * 100) / 100;
            if (finalRating > 4.85) finalRating = 4.8;
            p.set("rating", finalRating);
            p.set("reviewsCount", n);
            $app.saveNoValidate(p);
            seededProducts++;
            totalReviews += n;
            ratingSum += finalRating;
        }
    });
    return e.json(200, {
        seededProducts: seededProducts,
        totalReviews: totalReviews,
        perProductTarget: perProduct,
        avgRating: seededProducts > 0 ? Math.round((ratingSum / seededProducts) * 100) / 100 : 0,
    });
});

// ─── Admin: seed starter catalog (~100 products, idempotent by title) ───
routerAdd("POST", "/api/admin/seed-products", function (e) {
    if (!e.auth?.getBool("isAdmin")) throw new ForbiddenError("Admin access required");

    var CATALOG = {
        "Eletrônicos": ["Fone Bluetooth TWS Pro", "Smartwatch Esportivo X7", "Caixa de Som Portátil 20W", "Carregador Rápido 65W GaN", "Power Bank 20000mAh", "Webcam HD 1080p", "Mouse Sem Fio Silencioso", "Teclado Mecânico RGB 60%", "Cabo USB-C 3m Reforçado", "Suporte de Celular para Carro"],
        "Casa": ["Jogo de Cama Microfibra Premium 4 Peças", "Cortina Blackout 2,00x1,70m", "Jogo de Toalhas 4 Peças Algodão", "Almofada Decorativa Veludo", "Tapete Antiderrapante 60x90", "Organizador de Armário 6 Peças", "Luminária de Mesa LED Dobrável", "Umidificador de Ar 300ml", "Kit Potes Herméticos 10 Peças", "Espelho de Parede Redondo 40cm"],
        "Moda": ["Camiseta Básica Algodão Premium", "Vestido Midi Floral", "Moletom com Capuz Unissex", "Calça Jeans Skinny Elasticizada", "Tênis Esportivo Leve Ultraleve", "Boné Aba Curva Bordado", "Bolsa Tiracolo Couro Sintético", "Óculos de Sol Polarizado", "Cinto Reversível Couro", "Pijama de Inverno Flanelado"],
        "Beleza": ["Escova Alisadora Cerâmica", "Kit Skincare Vitamina C", "Batom Matte Longa Duração", "Secador de Cabelo Íons 2000W", "Perfume Feminino Floral 100ml", "Cortador de Unhas Elétrico", "Máscara de Cílios Volume Extreme", "Creme Corporal Manteiga de Karité", "Aparador de Pelos Precisão", "Kit Pincéis de Maquiagem 12 Peças"],
        "Esportes": ["Halteres Ajustáveis 2x10kg", "Colchonete Dobrável EPS", "Bicicleta Ergométrica Compacta", "Kit Elásticos de Resistência 5 Peças", "Garrafa Térmica Inox 1L", "Bola de Futebol Society", "Tênis de Corrida Amortecimento", "Luvas de Academia Antiderrapante", "Corda de Pulo Digital Contador", "Mochila de Camping 40L Impermeável"],
        "Ferramentas": ["Parafusadeira Elétrica 3,6V", "Kit Chaves de Precisão 32 Peças", "Furadeira de Impacto 750W", "Trena Laser 40m", "Multímetro Digital Profissional", "Kit Alicates 4 Peças", "Serra Circular 1200W", "Lixadeira Orbital 300W", "Caixa de Ferramentas 180 Peças", "Lanterna LED Recarregável 1000lm"],
        "Brinquedos": ["Blocos de Montar 500 Peças", "Quebra-Cabeça 1000 Peças", "Drone Infantil com Câmera", "Carrinho de Controle Remoto 4x4", "Boneca Interativa 30 Frases", "Kit Experimentos Científicos", "Piscina de Bolinhas 120 Bolinhas", "Tatame Dobrável Infantil", "Piano Tapete Musical", "Helicóptero RC 3,5 Canais"],
        "Pet": ["Cama Pet Aconchegante Antiderrapante", "Bebedouro Fonte Filtrante 2L", "Arranhador para Gatos com Brinquedos", "Coleira Peitoral Refletiva", "Kit Escovação Dental Pet", "Comedouro Automático 4L", "Casinha Pet Impermeável Média", "Brinquedo Interativo Laser Pet", "Aquário Compacto 15L com LED", "Areia Higiênica Granulada 4kg"],
        "Cozinha": ["Air Fryer 5L Digital", "Jogo de Panelas Antiaderente 5 Peças", "Liquidificador Turbo 1200W", "Kit Facas Inox 6 Peças", "Cafeteira Elétrica 20 Cafés", "Panela de Pressão Elétrica 6L", "Mixer Portátil USB", "Forms de Silicone 20 Peças", "Escorredor de Louças Inox", "Tábua de Corte Bambu Dupla Face"],
        "Saúde": ["Massageador Percussivo Muscular", "Balance Board de Equilíbrio", "Nebulizador Ultrassônico Portátil", "Aparelho de Pressão Digital", "Oxímetro de Dedo Pulse", "Almofada Térmica Elétrica", "Cinta Modeladora Postural", "Kit Bandagem Kinesio 5 Rolos", "Andador Dobrável com Rodinhas", "Umidificador Pessoal de Ar"],
    };
    var DESC_TEMPLATES = [
        "{t} com excelente custo-benefício. Frete rápido para todo o Brasil, qualidade garantida e até 90 dias para devolução grátis.",
        "Conheça o {t}: praticidade e durabilidade no dia a dia. Milhares de clientes satisfeitos e envio em até 24h.",
        "{t} selecionado pela nossa curadoria global. Qualidade testada, pagamento seguro e rastreio em tempo real.",
        "Aproveite o {t} com desconto de atacado. Compre agora e receba em casa com proteção ao comprador.",
    ];

    var collection = $app.findCollectionByNameOrId("products");
    var created = 0;
    var skipped = 0;
    var idx = 0;
    Object.keys(CATALOG).forEach(function (catName) {
        var cat = null;
        try { cat = $app.findFirstRecordByFilter("categories", "name = {:n}", { n: catName }); } catch (ex) { cat = null; }
        if (!cat) {
            cat = new Record($app.findCollectionByNameOrId("categories"));
            cat.set("name", catName);
            $app.saveNoValidate(cat);
        }
        CATALOG[catName].forEach(function (title) {
            idx++;
            var exists = 0;
            try { exists = $app.findRecordsByFilter("products", "title = {:t}", "", 1, 0, { t: title }).length; } catch (ex) { /* noop */ }
            if (exists > 0) { skipped++; return; }

            var base = Math.round((19.9 + Math.random() * 460) * 100) / 100;
            var factor = 1.3 + Math.random() * 0.9;
            var p = new Record(collection);
            p.set("title", title);
            p.set("description", DESC_TEMPLATES[idx % DESC_TEMPLATES.length].replace("{t}", title));
            p.set("price", base);
            p.set("originalPrice", Math.round(base * factor * 100) / 100);
            p.set("image", "/banners/p/" + (1 + (idx % 12)) + ".svg");
            p.set("category", cat.id);
            p.set("active", true);
            $app.saveNoValidate(p);
            created++;
        });
    });
    return e.json(200, { created: created, skipped: skipped, total: created + skipped });
});
