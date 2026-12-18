import { app } from './app.js';
import { config } from './lib/config.js';
import { loadDemo } from './engine/store.js';

loadDemo();
app.listen(config.port, () => console.log(`InsightFlow API listening on :${config.port}`));
