// Local mock of the Asaas API (sandbox.asaas.com shape) for dev/testing.
// Run: node .freebuff/mock-asaas.mjs   (listens on 8199)
// Then start PocketBase with:
//   PIX_ASAAS_API_KEY=mockkey PIX_ASAAS_BASE_URL=http://localhost:8199/api/v3
import http from 'node:http';

const PORT = Number(process.env.MOCK_ASAAS_PORT || 8199);
let seq = 0;
const customers = [];
const webhooks = [];

const json = (res, code, data) => {
    res.writeHead(code, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
};

// 1x1 transparent PNG
const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';

const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    console.log(`[mock-asaas] ${req.method} ${url.pathname}${url.search}`);

    if (req.method === 'GET' && url.pathname === '/api/v3/customers') {
        const ref = url.searchParams.get('externalReference');
        const found = customers.filter((c) => c.externalReference === ref);
        return json(res, 200, { object: 'list', data: found, totalCount: found.length });
    }

    if (req.method === 'POST' && url.pathname === '/api/v3/customers') {
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', () => {
            const body = JSON.parse(raw || '{}');
            const cus = { object: 'customer', id: `cus_mock_${++seq}`, ...body };
            customers.push(cus);
            json(res, 200, cus);
        });
        return;
    }

    if (req.method === 'POST' && url.pathname === '/api/v3/payments') {
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', () => {
            const body = JSON.parse(raw || '{}');
            const id = `pay_mock_${++seq}`;
            const copyPaste = `00020126580014br.gov.bcb.pix0136contato@lojashopee.com.br52040000530398654${String(body.value || 0).padStart(6, '0')}5802BR5913SHOPEE STORE6006BRASIL6304ABCD`;
            json(res, 200, {
                object: 'payment',
                id,
                customer: body.customer,
                billingType: body.billingType || 'PIX',
                value: body.value,
                status: 'PENDING',
                dueDate: body.dueDate,
                description: body.description,
                externalReference: body.externalReference,
                pixQrCode: { encodedImage: PNG_1PX, payload: copyPaste },
                pixCopyPaste: copyPaste,
            });
        });
        return;
    }

    if (req.method === 'GET' && url.pathname === '/api/v3/webhooks') {
        return json(res, 200, { object: 'list', data: webhooks, totalCount: webhooks.length });
    }

    if (req.method === 'POST' && url.pathname === '/api/v3/webhooks') {
        let raw = '';
        req.on('data', (c) => (raw += c));
        req.on('end', () => {
            const body = JSON.parse(raw || '{}');
            const wh = { object: 'webhook', id: `wh_mock_${++seq}`, ...body, authToken: body.authToken || '' };
            webhooks.push(wh);
            json(res, 200, wh);
        });
        return;
    }

    json(res, 404, { message: 'not found' });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log(`[mock-asaas] listening on http://localhost:${PORT}/api/v3`);
});