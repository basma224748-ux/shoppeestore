// Static PIX "BR Code" (EMV QR) generator — no external API needed.
// Builds the payload per the Banco Central spec and appends CRC16-CCITT.

const idLen = (id, value) => `${String(id).padStart(2, '0')}${String(value.length).padStart(2, '0')}${value}`;

const crc16ccitt = (payload) => {
    let crc = 0xffff;
    for (let i = 0; i < payload.length; i++) {
        crc ^= payload.charCodeAt(i) << 8;
        for (let j = 0; j < 8; j++) {
            crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
};

/**
 * @param {object} opts
 * @param {string} opts.key           — the store's PIX key (CPF, e-mail, phone or random)
 * @param {number} [opts.amount]      — optional amount in BRL (2 decimals)
 * @param {string} [opts.merchantName]— max 25 chars, uppercased
 * @param {string} [opts.merchantCity]— max 15 chars, uppercased
 * @param {string} [opts.txid]        — default "***" (static QR)
 * @returns {string} the full EMV payload string
 */
export const buildPixPayload = ({ key, amount, merchantName = 'SHOPEE STORE', merchantCity = 'BRASIL', txid = '***' }) => {
    const cleanKey = String(key || '').trim();
    if (!cleanKey) return '';

    const merchantAccount = idLen(0, 'br.gov.bcb.pix') + idLen(1, cleanKey);
    const payload =
        idLen(0, '01') +
        idLen(26, merchantAccount) +
        idLen(52, '0000') +
        idLen(53, '986') +
        (Number.isFinite(amount) && amount > 0 ? idLen(54, amount.toFixed(2)) : '') +
        idLen(58, 'BR') +
        idLen(59, merchantName.slice(0, 25).toUpperCase()) +
        idLen(60, merchantCity.slice(0, 15).toUpperCase()) +
        idLen(62, idLen(5, txid.slice(0, 25)));

    return payload + idLen(63, crc16ccitt(payload + '6304'));
};