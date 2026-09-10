import fs from 'node:fs';
import { schema } from './schema-source.mjs';
fs.mkdirSync('spec/schemas/vnext', { recursive: true });
fs.writeFileSync('spec/schemas/vnext/profile.schema.json', JSON.stringify(schema, null, 2) + '\n');
