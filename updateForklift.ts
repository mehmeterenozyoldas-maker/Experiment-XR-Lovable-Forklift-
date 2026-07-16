import * as fs from 'fs';

const p = './src/components/Warehouse.tsx';
let content = fs.readFileSync(p, 'utf8');

content = content.replace(/meshStandardMaterial/g, 'meshPhysicalMaterial');

fs.writeFileSync(p, content);
console.log("Warehouse updated.");
