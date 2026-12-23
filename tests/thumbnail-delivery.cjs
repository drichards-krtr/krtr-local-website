const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
let expanded = null, opened = 0;
const modules = new Map();
function load(file) {
  file = path.resolve(file);
  if (modules.has(file)) return modules.get(file);
  const module = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(name => {
    if (name === 'react') return { ...React, useRef: () => ({ current: { showModal() { opened++; } } }), useState: initial => [initial === null ? expanded : initial, next => { expanded = next; }] };
    if (name === './NrcsCloudinaryPicker') return { __esModule: true, default: () => null };
    if (name === './PublicInteractions') return { trackPublicEvent() {} };
    if (name === '@/lib/thumbnailImage') return load('lib/thumbnailImage.ts');
    return require(name);
  }, module, module.exports);
  modules.set(file, module.exports);
  return module.exports;
}
const { thumbnailImage } = load('lib/thumbnailImage.ts');
const original = 'https://res.cloudinary.com/example/image/upload/v123/events/readable-flyer.png';
const thumb = thumbnailImage(original, '112px', [224, 448]);
assert.match(thumb.src, /c_limit,w_448\/f_auto\/q_auto:good\/v123\/events\/readable-flyer.png$/);
assert.equal(thumb.sizes, '112px');
assert.equal(thumb.srcSet.split(', ').length, 2);
for (const unchanged of [
  '/local-flyer.png', 'https://example.com/image.jpg',
  'https://res.cloudinary.com/example/image/upload/s--signature--/v123/file.png',
  'https://res.cloudinary.com/example/image/upload/c_crop,w_100/v123/file.png',
  original + '?__cld_token__=signed',
  original.replace('/image/', '/video/'),
]) assert.deepEqual(thumbnailImage(unchanged, '112px'), { src: unchanged });
assert.deepEqual(thumbnailImage(original, '112px', [123]), { src: original });
const logo = thumbnailImage(original, '280px', [280, 560]);
assert.match(logo.srcSet, /w_280.*280w, .*w_560.*560w/);
const EventImage = load('components/public/EventImage.tsx').default;
const props = { src: original, title: 'Readable flyer' };
const initial = EventImage(props);
const html = renderToStaticMarkup(initial);
assert.ok(!html.includes(`src="${original}"`), 'No original image request exists before activation');
assert.ok(!html.includes('Original event artwork'), 'Closed dialog has no large image element');
assert.match(html, /loading="lazy"/);
assert.match(html, /w-28/);
initial.props.children[0].props.onClick();
assert.equal(opened, 1);
const openedHtml = renderToStaticMarkup(EventImage(props));
assert.ok(openedHtml.includes(`src="${original}"`), 'Activation requests the exact original for readable flyer text');
assert.match(openedHtml, /max-h-\[75dvh\]/);
assert.equal(expanded, original);
const ImageField = load('apps/nrcs/components/NrcsCloudinaryImageField.tsx').default;
const fieldHtml = renderToStaticMarkup(ImageField({ initialUrl: original, label: 'Artwork', name: 'image_url' }));
assert.ok(fieldHtml.includes(`name="image_url" value="${original}"`), 'NRCS keeps the canonical original URL in submitted form data');
assert.match(fieldHtml, /<img[^>]+c_limit,w_640/);
assert.ok(!fieldHtml.includes(`<img src="${original}"`));
console.log('PASS: bounded responsive thumbnails and logo sizes, unchanged signed/external/transformed URLs, lazy thumbnail, original absent before click, exact original after click, and NRCS canonical form URL retained.');
