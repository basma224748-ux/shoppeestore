import Pocketbase from 'pocketbase';

const POCKETBASE_API_URL = import.meta.env.VITE_API_URL || 'https://shoppeestore-production.up.railway.app';

const pocketbaseClient = new Pocketbase(POCKETBASE_API_URL);

export default pocketbaseClient;

export { pocketbaseClient };
