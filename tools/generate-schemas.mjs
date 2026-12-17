import fs from 'node:fs';
import { schema } from './schema-source.mjs';
import { schema as contract2 } from './schema-source-contract2.mjs';
fs.mkdirSync('spec/schemas/vnext', { recursive: true });
fs.writeFileSync('spec/schemas/vnext/profile.schema.json', JSON.stringify(schema, null, 2) + '\n');
fs.writeFileSync('spec/schemas/vnext/contract-2.schema.json', JSON.stringify(contract2, null, 2) + '\n');
