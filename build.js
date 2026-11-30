// Builds the whole game into one file: index.html at the repo root, which is what GitHub Pages serves.
const fs = require('fs'), path = require('path');
const src = f => fs.readFileSync(path.join(__dirname, 'src', f), 'utf8');
const strip = s => s.replace(/\nif \(typeof module !== 'undefined'\) module\.exports[^\n]*\n?/g, '\n');
const js = ['holes.js', 'core.js', 'courses.js', 'upgrades.js', 'render.js', 'audio.js', 'game.js'].map(f => strip(src(f))).join('\n');
const html = src('index.template.html').replace('/*CSS*/', () => src('style.css')).replace('/*JS*/', () => js);
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log('built index.html', (html.length / 1024).toFixed(1) + ' KB');
