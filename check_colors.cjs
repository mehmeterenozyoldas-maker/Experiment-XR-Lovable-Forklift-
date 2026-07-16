const fs = require('fs');
const content = fs.readFileSync('src/components/Forklift.tsx', 'utf8');
const matches = content.match(/#[A-Fa-f0-9]{3,6}/g) || [];
console.log(Array.from(new Set(matches.map(m=>m.toLowerCase()))).sort());
