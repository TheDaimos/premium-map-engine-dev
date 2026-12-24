import { noiseVolume } from './noise3d.js';
const data = noiseVolume();
postMessage(data, [data.buffer]);
