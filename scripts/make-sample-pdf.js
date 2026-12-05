// Generates a simple, valid multi-page PDF for manual testing.
// Usage: node scripts/make-sample-pdf.js <output> [pages]
const fs = require('node:fs');
const path = require('node:path');

const output = process.argv[2] ?? 'sample.pdf';
const pageCount = Number.parseInt(process.argv[3] ?? '12', 10);

const chapters = [
  ['El arte de leer despacio', 'Leer no es recorrer palabras: es dejar que una idea se quede un rato.'],
  ['Una biblioteca pequena', 'Pocos libros, bien elegidos, valen mas que un estante entero sin orden.'],
  ['La luz de la tarde', 'Hay paginas que solo se entienden con la luz de una tarde tranquila.'],
  ['Notas al margen', 'Un lapiz y una idea a tiempo pueden cambiar el sentido de un capitulo.'],
  ['El silencio util', 'El silencio no es ausencia de sonido, sino espacio para pensar.'],
  ['Volver atras', 'Releer es una forma de conversar con quien fuimos.'],
  ['Ritmo', 'Cada lector tiene su tempo; forzarlo arruina el placer.'],
  ['Mapas', 'Un buen indice es un mapa, y un mapa se recorre con curiosidad.'],
  ['La pagina en blanco', 'El margen tambien habla: deja respirar lo que estas leyendo.'],
  ['Constancia', 'Diez minutos al dia hacen mas que una tarde entera cada mes.'],
  ['El regalo', 'Un libro prestado es una confianza que viaja en el tiempo.'],
  ['Ultima pagina', 'Terminar un libro es abrir una pregunta nueva.'],
];

function escapeText(value) {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

const objects = [];
objects.push('<< /Type /Catalog /Pages 2 0 R >>');

const kids = [];
for (let index = 0; index < pageCount; index += 1) {
  kids.push(`${4 + index * 2} 0 R`);
}
objects.push(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pageCount} >>`);
objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

for (let index = 0; index < pageCount; index += 1) {
  const [heading, body] = chapters[index % chapters.length];
  const folio = index + 1;
  const content = [
    'BT',
    '/F1 11 Tf',
    '0.42 0.42 0.42 rg',
    `60 792 Td (ReadThePDF - documento de prueba) Tj`,
    '0.14 0.14 0.16 rg',
    '/F1 26 Tf',
    '0 -78 Td',
    `(${escapeText(heading)}) Tj`,
    '/F1 13 Tf',
    '0 -42 Td',
    `(${escapeText(body)}) Tj`,
    '0 -26 Td',
    '(Este PDF se genero para probar la importacion, el zoom, el salto de pagina) Tj',
    '0 -18 Td',
    '(y el guardado automatico de la ultima pagina leida.) Tj',
    '/F1 11 Tf',
    '0.42 0.42 0.42 rg',
    '0 -300 Td',
    `(Pagina ${folio} de ${pageCount}) Tj`,
    'ET',
  ].join('\n');

  objects.push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`
  );
  objects.push(`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
}

let pdf = '%PDF-1.4\n';
const offsets = [];

objects.forEach((body, index) => {
  offsets.push(Buffer.byteLength(pdf));
  pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
});

const xrefOffset = Buffer.byteLength(pdf);
pdf += `xref\n0 ${objects.length + 1}\n`;
pdf += '0000000000 65535 f \n';
offsets.forEach((offset) => {
  pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
});
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true });
fs.writeFileSync(output, pdf, 'binary');
console.log(`Wrote ${path.resolve(output)} (${pageCount} pages, ${Buffer.byteLength(pdf)} bytes)`);
