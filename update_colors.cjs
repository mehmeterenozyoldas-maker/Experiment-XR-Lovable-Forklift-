const fs = require('fs');

let content = fs.readFileSync('src/components/Forklift.tsx', 'utf8');

// Replace bright red/orange/yellow accents
content = content.replace(/#e63946/g, '#1e293b'); // Dark blue/slate
content = content.replace(/#fca311/g, '#334155'); 
content = content.replace(/#f87171/g, '#475569');
content = content.replace(/#ef4444/g, '#334155');
content = content.replace(/#22c55e/g, '#1e293b');
content = content.replace(/#4ade80/g, '#334155');
content = content.replace(/#3b82f6/g, '#1e293b');
content = content.replace(/#60a5fa/g, '#334155');
content = content.replace(/#eab308/g, '#1e293b');
content = content.replace(/#fbbf24/g, '#334155');
content = content.replace(/#c0c0c0/g, '#111827');

fs.writeFileSync('src/components/Forklift.tsx', content);

let warehouseContent = fs.readFileSync('src/components/Warehouse.tsx', 'utf8');
warehouseContent = warehouseContent.replace(/#eab308/g, '#334155');
warehouseContent = warehouseContent.replace(/#f97316/g, '#1e293b');
warehouseContent = warehouseContent.replace(/#ef4444/g, '#3b82f6');
warehouseContent = warehouseContent.replace(/#d946ef/g, '#0284c7');
warehouseContent = warehouseContent.replace(/#22c55e/g, '#0ea5e9');
warehouseContent = warehouseContent.replace(/#8b5cf6/g, '#0369a1');

// Remove ambient lights / spot lights when lightsOn is false, keep headlights. Wait, I should do this carefully via multi_edit_file, so I'll just change colors here.
fs.writeFileSync('src/components/Warehouse.tsx', warehouseContent);

let robotContent = fs.readFileSync('src/components/Robot.tsx', 'utf8');
robotContent = robotContent.replace(/#c28e5c/g, '#334155');
fs.writeFileSync('src/components/Robot.tsx', robotContent);
