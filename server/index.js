import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';

const app = createApp({ distDir: fileURLToPath(new URL('../dist/', import.meta.url)) });
const port = Number(process.env.PORT || 3001);
const host = process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => console.log('Rupesh Vastralaya API listening on port ' + port));
