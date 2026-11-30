const base = 'http://localhost:3001';
const tiny = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAf/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCdABmX/9k=';
const r = await fetch(`${base}/api/photo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ dataUrl: tiny }) });
const d = await r.json();
console.log('upload:', r.status, JSON.stringify(d));
const img = await fetch(`${base}/api/photo?id=${d.id}`);
console.log('fetch:', img.status, img.headers.get('content-type'), (await img.arrayBuffer()).byteLength, 'bytes');
const page = await fetch(base);
console.log('index:', page.status, page.headers.get('content-type'), (await page.text()).includes('Guess Who'));
