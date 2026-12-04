import fs from 'fs';
import path from 'path';

const distDir = path.resolve('dist');
const htmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(htmlPath)) {
  console.error('dist/index.html not found! Run npm run build first.');
  process.exit(1);
}

let html = fs.readFileSync(htmlPath, 'utf-8');

// Find CSS & JS bundle in dist/assets
const assetsDir = path.join(distDir, 'assets');
const files = fs.readdirSync(assetsDir);

const cssFile = files.find(f => f.endsWith('.css'));
const jsFile = files.find(f => f.endsWith('.js'));

if (!cssFile || !jsFile) {
  console.error('Could not find CSS or JS bundle in dist/assets');
  process.exit(1);
}

const cssContent = fs.readFileSync(path.join(assetsDir, cssFile), 'utf-8');
let jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf-8');

// Use optimized logo if present, else fallback
const optLogoPath = path.resolve('public/logo-optimized.png');
const stdLogoPath = path.resolve('public/logo.png');
const logoPath = fs.existsSync(optLogoPath) ? optLogoPath : stdLogoPath;

let logoDataUrl = './logo.png';
if (fs.existsSync(logoPath)) {
  const logoBuffer = fs.readFileSync(logoPath);
  logoDataUrl = `data:image/png;base64,${logoBuffer.toString('base64')}`;
}

// Inject logoDataUrl once into JS global scope
jsContent = `window.__RV_LOGO__ = ${JSON.stringify(logoDataUrl)};\n` + jsContent;

// Replace src:"/logo.png" or src:"./logo.png" in JS with window.__RV_LOGO__
jsContent = jsContent.replace(/src:\s*["']\/logo\.png["']/g, 'src:window.__RV_LOGO__');
jsContent = jsContent.replace(/src:\s*["']\.\/logo\.png["']/g, 'src:window.__RV_LOGO__');

// Replace favicon in html head
html = html.replace(/href=["']\.\/logo\.png["']/g, `href="${logoDataUrl}"`);
html = html.replace(/href=["']\/logo\.png["']/g, `href="${logoDataUrl}"`);

// Replace external CSS link with inline <style>
html = html.replace(
  /<link rel="stylesheet"[^>]*href=["'][^"']*\.css["'][^>]*>/i,
  `<style>\n${cssContent}\n</style>`
);

// Replace external JS script with inline <script>
html = html.replace(
  /<script type="module"[^>]*src=["'][^"']*\.js["'][^>]*><\/script>/i,
  `<script>\n${jsContent}\n</script>`
);

// Write standalone single-file HTML
const standaloneDistPath = path.join(distDir, 'rupesh-vastralaya-single-file.html');
const standaloneRootPath = path.resolve('rupesh-vastralaya-standalone.html');

fs.writeFileSync(standaloneDistPath, html, 'utf-8');
fs.writeFileSync(standaloneRootPath, html, 'utf-8');

const sizeMb = (fs.statSync(standaloneRootPath).size / (1024 * 1024)).toFixed(2);

console.log(`✅ Standalone single HTML file created successfully (${sizeMb} MB):`);
console.log('   - ' + standaloneRootPath);

