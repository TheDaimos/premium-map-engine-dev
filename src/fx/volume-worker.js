import { bakeVolume } from './cloud-volume.js';
onmessage = (e) => { const volume = bakeVolume(e.data.job); postMessage({ n: e.data.n, volume }, [volume.data.buffer]); };
