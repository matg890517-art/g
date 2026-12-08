// Loads the vendored Matter.js in Node (the browser gets it from a <script> tag).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
export const Matter = require('../vendor/matter.min.js');
