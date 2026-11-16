import {Zernio} from '@zernio/node';
import { getRequiredEnv } from './env.js';

const zernio = new Zernio({
    apiKey: getRequiredEnv("ZERNIO_API_KEY"),
    baseURL: "https://zernio.com/api",
    timeout: 15000,
});

export default zernio;
