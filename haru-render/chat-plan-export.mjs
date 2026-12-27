// Keep every export on the user's device. Only the selected fields reach a file writer.
const mime = {
  jpg: 'image/jpeg',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  zip: 'application/zip'
};

function selectedContent(plan, include) {
  const rows = plan.stops.map(stop => {
    const details = [stop.kind, stop.duration, stop.who, stop.location];
    if (include.budget && stop.cost) details.push('Est. ' + stop.cost);
    return {
      times: [stop.start, stop.end].filter(Boolean),
      title: stop.title,
      details: details.filter(Boolean).join(' · '),
      notes: include.notes ? stop.notes : ''
    };
  });
  const proposals = !rows.length && plan.proposals.length;
  if (proposals) {
    for (const title of plan.proposals) rows.push({title, times: []});
  }
  return {
    title: plan.title, date: plan.date, owner: plan.owner, times: plan.times, context: plan.context,
    heading: proposals ? 'Proposed places & activities' : 'Itinerary',
    rows,
    budget: include.budget ? plan.budget : '',
    checklist: include.checklist ? plan.checklist : [],
    notes: include.notes ? plan.notes : ''
  };
}

const width = 595;
const height = 842;
const margin = 40;
const right = width - margin;
const measure = document.createElement('canvas').getContext('2d');
const graphemes = typeof Intl.Segmenter === 'function' && new Intl.Segmenter(undefined, {granularity:'grapheme'});
const ink = '#221c23';
const muted = '#514954';
const wine = '#8a1038';
const rule = '#d9b8c2';
const serif = 'Georgia, "Times New Roman", serif';
const sans = 'Arial, sans-serif';

function wrap(text, font, maxWidth) {
  measure.font = font;
  const lines = [];
  for (const paragraph of text.trim().split(/\n+/)) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? line + ' ' + word : word;
      if (measure.measureText(candidate).width <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      if (measure.measureText(word).width <= maxWidth) continue;
      line = '';
      const letters = graphemes ? Array.from(graphemes.segment(word), part => part.segment) : Array.from(word);
      for (const letter of letters) {
        if (line && measure.measureText(line + letter).width > maxWidth) {
          lines.push(line);
          line = '';
        }
        line += letter;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

// Store measured lines and rules, not bitmaps. A long itinerary only needs one canvas at a time.
function layout(plan, format) {
  const pdf = format === 'pdf';
  const word = format === 'docx';
  const jpg = format === 'jpg';
  const dense = plan.rows.length > 4 || plan.rows.some(row => row.notes || row.details || row.times.length > 1);
  const bodySize = word ? 17 : dense ? 18 : 24;
  const font = bodySize + 'px ' + (word ? sans : serif);
  const headingFont = 'bold ' + (word ? 21 : 24) + 'px ' + serif;
  const smallFont = (word ? 13 : 16) + 'px ' + sans;
  const bodyWidth = right - margin;
  const bottom = height - 36;
  const pages = [[]];
  let page = pages[0];
  let y = margin;

  function print(text, x, top, style, color = ink, align = 'left') {
    page.push({type:'text', text, x, y:top, font:style, color, align});
  }
  function line(x, top, x2, end, color = rule) {
    page.push({type:'line', x, y:top, x2, end, color});
  }
  function divider(color) {
    line(margin, y, right, y, color);
  }
  function ensure(space) {
    if (y + space <= bottom) return;
    page = [];
    pages.push(page);
    y = margin;
    const label = wrap(plan.title, smallFont, bodyWidth - 96);
    print(label[0] + (label.length > 1 ? '…' : ''), margin, y, smallFont, wine);
    y += 26;
    divider();
    y += 14;
  }
  function paragraph(text, style, leading, color, center = false) {
    if (!text) return;
    for (const part of wrap(text, style, bodyWidth)) {
      ensure(leading);
      print(part, center ? width / 2 : margin, y, style, color, center ? 'center' : 'left');
      y += leading;
    }
  }

  const titleSize = word ? 39 : plan.title.length > 34 ? 35 : 54;
  const titleFont = (pdf ? 'italic bold ' : 'bold ') + titleSize + 'px ' + (word ? sans : serif);
  paragraph(plan.title, titleFont, titleSize * 1.15, word ? ink : wine, pdf);
  y += 8;
  const metaFont = word ? font : '23px ' + serif;
  paragraph(word ? plan.owner : plan.date, metaFont, word ? 24 : 29, ink, pdf);
  paragraph(word ? plan.date : plan.owner, metaFont, word ? 24 : 29, ink, pdf);
  y += 4;
  paragraph(plan.times, smallFont, 21, muted, pdf);
  paragraph(plan.context, smallFont, 21, muted, pdf);
  y += 20;

  const timed = plan.rows.some(row => row.times.length);
  const timeWidth = timed ? (word ? 124 : 137) : 0;
  const placeX = margin + timeWidth + (pdf ? 26 : timed ? 10 : 0);
  const titleStyle = (jpg ? 'bold ' : '') + bodySize + 'px ' + (pdf ? serif : sans);
  const timeStyle = (jpg ? 'bold ' : '') + (bodySize - 1) + 'px ' + (pdf ? serif : sans);
  const leading = bodySize + 5;
  for (const [index, row] of plan.rows.entries()) {
    const textLines = [];
    for (const [text, style, step, color] of [
      [row.title, titleStyle, leading, ink],
      [row.details, smallFont, word ? 18 : 21, muted],
      [row.notes, smallFont, word ? 18 : 21, muted]
    ]) {
      if (!text) continue;
      for (const part of wrap(text, style, right - placeX)) textLines.push({part, style, step, color});
    }
    const timeLines = row.times.flatMap(time => wrap(time, timeStyle, timeWidth - 12));
    const textHeight = textLines.reduce((sum, item) => sum + item.step, 0);
    const pad = word ? 12 : dense ? 10 : 16;
    const rowHeight = Math.max(timeLines.length * leading, textHeight) + pad * 2;
    const needsHeading = !index || y + rowHeight > bottom;
    if (needsHeading) {
      ensure(Math.min(rowHeight, 580) + (word ? 70 : 53));
      if (!word) divider(wine);
      y += word ? 2 : 15;
      const label = word ? plan.heading : plan.heading.toUpperCase();
      print(label, pdf ? width / 2 : margin, y, word ? headingFont : 'bold 18px ' + sans, wine, pdf ? 'center' : 'left');
      y += word ? 30 : 28;
      if (word && timed) {
        page.push({type:'fill', x:margin, y, w:bodyWidth, h:32, color:'#f8e9ed'});
        print('Time', margin + 9, y + 8, 'bold ' + font);
        print('Place', placeX, y + 8, 'bold ' + font);
        y += 32;
      }
    }
    const top = y;
    y += pad;
    const marker = margin + timeWidth;
    if (pdf) {
      const mid = y + bodySize / 2;
      const end = index + 1 === plan.rows.length ? mid : Math.min(top + rowHeight, bottom);
      line(marker, needsHeading ? mid : top, marker, end, wine);
      page.push({type:'dot', x:marker, y:mid, color:wine});
    }
    timeLines.forEach((time, i) => {
      print(time, pdf ? marker - 19 : margin + (word ? 9 : 0), y + i * leading,
        timeStyle, jpg ? wine : ink, pdf ? 'right' : 'left');
    });
    const firstPage = page;
    for (const {part, style, step, color} of textLines) {
      ensure(step);
      print(part, placeX, y, style, color);
      y += step;
    }
    if (firstPage === page) y = Math.max(y, top + pad + timeLines.length * leading);
    y += pad;
    if (!pdf && index + 1 < plan.rows.length) divider();
  }

  const checks = plan.checklist.map(item => ({
    done:item.done, lines:wrap(item.text, font, bodyWidth - 32)
  }));
  const paired = jpg && plan.budget && checks.length > 0 && checks.length <= 3
    && wrap(plan.budget, 'bold 36px ' + serif, 198).length === 1
    && checks.every(item => item.lines.length === 1 && wrap(item.lines[0], font, 241).length === 1);
  const checkStep = bodySize + 9;
  function drawCheck(item, x) {
    ensure(item.lines.length * checkStep);
    page.push({type:'check', x, y:y+2, size:bodySize-2, done:item.done, color:wine});
    for (const part of item.lines) {
      print(part, x + 30, y, font);
      y += checkStep;
    }
  }
  if (paired) {
    ensure(60 + Math.max(50, checkStep * checks.length));
    divider(wine);
    y += 18;
    const start = y;
    print('Budget', margin, y, headingFont, wine);
    print(plan.budget, margin, y + 33, 'bold 36px ' + serif, wine);
    print('Checklist', 278, y, headingFont, wine);
    y += 34;
    for (const item of checks) drawCheck(item, 278);
    y = Math.max(start + 78, y);
    line(253, start, 253, y, rule);
    y += 13;
  } else {
    if (plan.budget) {
      const budgetFont = 'bold ' + font;
      const parts = wrap(plan.budget, budgetFont, bodyWidth - 110);
      ensure(parts.length * leading + 30);
      divider(wine);
      y += 15;
      print('Budget', margin, y, headingFont, wine);
      for (const part of parts) {
        print(part, right, y, budgetFont, wine, 'right');
        y += leading;
      }
      y += 15;
    }
    if (checks.length) {
      ensure(48 + checkStep * checks[0].lines.length);
      divider();
      y += 14;
      print('Checklist', margin, y, headingFont, wine);
      y += 33;
      for (const item of checks) drawCheck(item, margin);
      y += 9;
    }
  }
  if (plan.notes) {
    ensure(48 + leading);
    divider();
    y += 14;
    print('Notes', margin, y, headingFont, wine);
    y += 32;
    paragraph(plan.notes, font, leading, ink);
  }
  if (pages.length > 1) {
    for (const [i, sheet] of pages.entries()) {
      page = sheet;
      print((i+1) + ' / ' + pages.length, right, height - 27, '13px ' + sans, muted, 'right');
    }
  }
  return pages;
}

function paint(canvas, page, format, scale) {
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d', {alpha:false});
  ctx.scale(scale, scale);
  ctx.fillStyle = format === 'jpg' ? '#fff2f4' : '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.textBaseline = 'top';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const item of page) {
    const {x, y, color, size} = item;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    switch (item.type) {
      case 'text':
        ctx.font = item.font;
        ctx.textAlign = item.align;
        ctx.fillText(item.text, x, y);
        break;
      case 'line':
        ctx.moveTo(x, y);
        ctx.lineTo(item.x2, item.end);
        ctx.stroke();
        break;
      case 'fill':
        ctx.fillRect(x, y, item.w, item.h);
        break;
      case 'dot':
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.fill();
        break;
      case 'check':
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x, y, size, size);
        if (item.done) {
          ctx.lineWidth = 2.8;
          ctx.moveTo(x + 3, y + size / 2);
          ctx.lineTo(x + size * .43, y + size - 4);
          ctx.lineTo(x + size, y + 1);
          ctx.stroke();
        }
        break;
    }
  }
}

// DOCX packages and multi-image downloads both use ZIP with the stored method.
// JPEGs are already compressed and the editable Word XML is small.
const encoder = new TextEncoder();
const crcTable = Uint32Array.from({length:256}, (_, value) => {
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  }
  return value;
});

function zip(entries, type) {
  const files = [];
  const directory = [];
  let offset = 0;
  let size = 0;
  for (const [path, data] of entries) {
    const name = encoder.encode(path);
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    let crc = 0xffffffff;
    for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
    const header = new DataView(new ArrayBuffer(30));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x0800, true);
    header.setUint16(12, 33, true); // ZIP epoch, 1 January 1980
    header.setUint32(14, crc ^ 0xffffffff, true);
    header.setUint32(18, bytes.length, true);
    header.setUint32(22, bytes.length, true);
    header.setUint16(26, name.length, true);
    files.push(header, name, bytes);

    const record = new DataView(new ArrayBuffer(46));
    record.setUint32(0, 0x02014b50, true);
    record.setUint16(4, 20, true);
    new Uint8Array(record.buffer, 6, 26).set(new Uint8Array(header.buffer, 4));
    record.setUint32(42, offset, true);
    directory.push(record, name);
    size += record.byteLength + name.length;
    offset += header.byteLength + name.length + bytes.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], {type});
}

function xmlText(value) {
  return value.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/\r?\n/g, '</w:t><w:br/><w:t xml:space="preserve">');
}

function wordParagraph(value, {size = 28, bold = false, color = '221C23', face = 'Arial', keep = false, after = 100, before = 0} = {}) {
  return `<w:p><w:pPr>${keep ? '<w:keepNext/>' : ''}<w:spacing w:before="${before}" w:after="${after}"/></w:pPr>
    <w:r><w:rPr><w:rFonts w:ascii="${face}" w:hAnsi="${face}"/>${bold ? '<w:b/>' : ''}
    <w:color w:val="${color}"/><w:sz w:val="${size}"/></w:rPr>
    <w:t xml:space="preserve">${xmlText(value)}</w:t></w:r></w:p>`;
}

function wordTable(rows) {
  const cell = (content, twips, header) =>
    `<w:tc><w:tcPr><w:tcW w:w="${twips}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:fill="F8E9ED"/>' : ''}</w:tcPr>${content}</w:tc>`;
  const contents = rows.map(({times, title, details, notes}, index) => {
    const header = index === 0;
    const first = wordParagraph(times.join('\n'), {bold:header, after:0});
    const second = [wordParagraph(title, {bold:header, after:0})];
    for (const text of [details, notes]) {
      if (text) second.push(wordParagraph(text, {size:23, color:'514954', before:50, after:0}));
    }
    return `<w:tr><w:trPr><w:cantSplit/>${header ? '<w:tblHeader/>' : ''}</w:trPr>
      ${cell(first, 2480, header)}${cell(second.join(''), 7826, header)}</w:tr>`;
  });
  return `<w:tbl><w:tblPr><w:tblW w:w="10306" w:type="dxa"/>
    <w:tblBorders><w:bottom w:val="single" w:sz="5" w:color="D9B8C2"/><w:insideH w:val="single" w:sz="5" w:color="D9B8C2"/></w:tblBorders>
    <w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="140" w:type="dxa"/><w:left w:w="150" w:type="dxa"/>
    <w:bottom w:w="140" w:type="dxa"/><w:right w:w="150" w:type="dxa"/></w:tblCellMar></w:tblPr>
    <w:tblGrid><w:gridCol w:w="2480"/><w:gridCol w:w="7826"/></w:tblGrid>${contents.join('')}</w:tbl>`;
}

function makeDocx(plan) {
  const heading = text => wordParagraph(text, {face:'Georgia', bold:true, size:36, color:'8A1038', keep:true, before:240, after:140});
  const paragraphs = [
    wordParagraph(plan.title, {size:72, bold:true, keep:true, after:180}),
    wordParagraph(plan.owner, {after:60}),
    wordParagraph(plan.date, {after:60})
  ];
  for (const text of [plan.times, plan.context]) {
    if (text) paragraphs.push(wordParagraph(text, {size:24, color:'514954', after:60}));
  }
  if (plan.rows.length) {
    paragraphs.push(heading(plan.heading));
    if (plan.rows.some(row => row.times.length)) {
      paragraphs.push(wordTable([{times:['Time'], title:'Place'}, ...plan.rows]));
    } else {
      for (const row of plan.rows) {
        paragraphs.push(wordParagraph([row.title, row.details, row.notes].filter(Boolean).join('\n')));
      }
    }
  }
  if (plan.budget) {
    paragraphs.push(`<w:p><w:pPr>
      <w:pBdr><w:bottom w:val="single" w:sz="5" w:space="9" w:color="D9B8C2"/></w:pBdr>
      <w:tabs><w:tab w:val="right" w:pos="10306"/></w:tabs><w:spacing w:before="240" w:after="240"/>
      </w:pPr><w:r><w:rPr><w:rFonts w:ascii="Georgia" w:hAnsi="Georgia"/><w:b/>
      <w:color w:val="8A1038"/><w:sz w:val="32"/></w:rPr><w:t>Budget</w:t><w:tab/>
      <w:t xml:space="preserve">${xmlText(plan.budget)}</w:t></w:r></w:p>`);
  }
  if (plan.checklist.length) {
    paragraphs.push(heading('Checklist'));
    for (const item of plan.checklist) {
      paragraphs.push(wordParagraph((item.done ? '☑  ' : '☐  ') + item.text));
    }
  }
  if (plan.notes) paragraphs.push(heading('Notes'), wordParagraph(plan.notes));

  const declaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  return zip([
    ['[Content_Types].xml', declaration + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`],
    ['_rels/.rels', declaration + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships>`],
    ['word/document.xml', declaration + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>${paragraphs.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="800" w:right="800" w:bottom="800" w:left="800" w:header="400" w:footer="400" w:gutter="0"/>
      </w:sectPr></w:body></w:document>`]
  ], mime.docx);
}

const printScale = 3;
async function jpeg(page, format) {
  const canvas = document.createElement('canvas');
  try {
    paint(canvas, page, format, printScale);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, mime.jpg, .96));
    if (!blob) throw Error('Could not create this page. Try closing other apps and retry.');
    return blob;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// Preserve device text shaping (including emoji and currency) on paper. ActualText
// carries the original Unicode strings for readers that support PDF tagged content.
function pdfText(page) {
  const lines = ['BT /F1 12 Tf 3 Tr'];
  for (const item of page) {
    if (item.type !== 'text') continue;
    measure.font = item.font;
    const textWidth = measure.measureText(item.text).width;
    let left = item.x;
    if (item.align === 'center') left -= textWidth / 2;
    if (item.align === 'right') left -= textWidth;
    const size = Number(/(\d+)px/.exec(item.font)[1]);
    let unicode = 'FEFF';
    for (let i = 0; i < item.text.length; i++) unicode += item.text.charCodeAt(i).toString(16).padStart(4, '0');
    const fallback = item.text.replace(/[^ -~]/g, '?').replace(/[()\\]/g, '\\$&');
    const scale = (textWidth / Math.max(1, fallback.length * .6)).toFixed(3);
    lines.push(`/Span << /ActualText <${unicode}> >> BDC`,
      `${scale} 0 0 ${size} ${left.toFixed(2)} ${height - item.y - size} Tm (${fallback}) Tj EMC`);
  }
  return lines.join('\n') + '\nET\n';
}

async function makePdf(pages) {
  const parts = [];
  const offsets = [0];
  let length = 0;
  function write(value) {
    parts.push(value);
    length += typeof value === 'string' ? value.length : value.size;
  }
  function object(body, stream) {
    offsets.push(length);
    write(`${offsets.length - 1} 0 obj\n<< ${body}`);
    if (stream) {
      write(` /Length ${stream.size} >>\nstream\n`);
      write(stream);
      write('\nendstream\n');
    } else {
      write(' >>\n');
    }
    write('endobj\n');
  }

  // PDF syntax and stream references are ASCII. Binary data goes into length-delimited blobs.
  write('%PDF-1.7\n');
  object('/Type /Catalog /Pages 2 0 R');
  const kids = pages.map((_, i) => (4 + i * 3) + ' 0 R').join(' ');
  object(`/Type /Pages /Count ${pages.length} /Kids [${kids}]`);
  object('/Type /Font /Subtype /Type1 /BaseFont /Courier');
  for (const page of pages) {
    const image = await jpeg(page, 'pdf');
    const id = offsets.length;
    object(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}]
      /Resources << /Font << /F1 3 0 R >> /XObject << /Plan ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R`);
    object(`/Type /XObject /Subtype /Image /Width ${width * printScale} /Height ${height * printScale}
      /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode`, image);
    object('', new Blob([`q ${width} 0 0 ${height} 0 0 cm /Plan Do Q\n`, pdfText(page)]));
  }
  const crossReference = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) write(String(offset).padStart(10, '0') + ' 00000 n \n');
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${crossReference}\n%%EOF\n`);
  return new Blob(parts, {type:mime.pdf});
}

function canShare(file) {
  return Boolean(navigator.share && navigator.canShare?.({files:[file]}));
}

async function download(file) {
  const url = URL.createObjectURL(file);
  if (window.__hjDownload) {
    try {
      await window.__hjDownload(url, file.name);
    } finally {
      URL.revokeObjectURL(url);
    }
    return;
  }
  const anchor = document.createElement('a');
  anchor.download = file.name;
  anchor.href = url;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function fileBase(plan) {
  const title = plan.title.normalize('NFC').replace(/[^\p{L}\p{N}\p{M}]+/gu, '-');
  const safe = Array.from(title).slice(0, 32).join('').replace(/^-+|-+$/g, '');
  return (safe || 'Plan') + '-' + plan.day;
}

export function openPlanExport(plan, {mk, btn, svgEl, icons}) {
  const dialog = mk('dialog');
  dialog.id = 'hj-plan-export';
  dialog.setAttribute('aria-labelledby', 'pl-export-title');
  const iconButton = (label, icon, onClick) => {
    const button = btn('', 'pe-round', onClick);
    button.setAttribute('aria-label', label);
    button.append(svgEl(icon));
    return button;
  };
  const header = mk('header');
  const title = mk('h2', '', 'Export plan');
  title.id = 'pl-export-title';
  const close = iconButton('Back to plan', icons.back, () => dialog.close());
  const expand = 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5';
  const shrink = 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5';
  const zoom = iconButton('Enlarge preview', expand, () => {
    const enlarged = dialog.classList.toggle('pe-zoom');
    zoom.setAttribute('aria-label', enlarged ? 'Fit preview' : 'Enlarge preview');
    zoom.replaceChildren(svgEl(enlarged ? shrink : expand));
    stage.scrollTo(0, 0);
  });
  header.append(close, title, zoom);
  const formats = mk('div', 'pe-formats');
  formats.setAttribute('role', 'group');
  formats.setAttribute('aria-label', 'File format');
  const symbols = {
    jpg: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-1 12 5-5 4 4 3-3 4 4M15 8h.5',
    docx: 'M6 3h8l5 5v13H6zM14 3v6h5M9 12h7m-7 4h7',
    pdf: 'M6 3h8l5 5v13H6zM14 3v6h5M9 17q6-10 3-6t4 6q-7-3-7 0Z'
  };
  let format = 'pdf';
  let pageIndex = 0;
  let pages;
  let content;
  let busy = false;
  for (const key of Object.keys(symbols)) {
    const button = btn(key.toUpperCase(), '', () => {
      if (format === key) return;
      format = key;
      refresh();
    });
    button.dataset.format = key;
    button.prepend(svgEl(symbols[key]));
    formats.append(button);
  }

  const stage = mk('div', 'pe-stage');
  const canvas = mk('canvas');
  canvas.setAttribute('role', 'img');
  stage.append(canvas);
  const pager = mk('div', 'pe-pager');
  const position = mk('span');
  position.setAttribute('aria-live', 'polite');
  const prev = iconButton('Previous page', icons.chevL, () => showPage(pageIndex - 1));
  const next = iconButton('Next page', icons.chevR, () => showPage(pageIndex + 1));
  const saveAll = btn('Save all (.zip)', 'pe-all', () => send('all'));
  pager.append(prev, position, next, saveAll);

  const options = mk('div', 'pe-options');
  options.setAttribute('role', 'group');
  options.setAttribute('aria-label', 'Include in export');
  const include = {
    budget: Boolean(plan.budget || plan.stops.some(stop => stop.cost)),
    checklist: plan.checklist.length > 0,
    notes: Boolean(plan.notes || plan.stops.some(stop => stop.notes))
  };
  for (const [key, present] of Object.entries(include)) {
    if (!present) continue;
    const label = mk('label');
    const checkbox = mk('input');
    checkbox.type = 'checkbox';
    checkbox.checked = true;
    checkbox.onchange = () => {
      include[key] = checkbox.checked;
      refresh();
    };
    label.append(checkbox, key[0].toUpperCase() + key.slice(1));
    options.append(label);
  }
  options.hidden = !options.childElementCount;
  const actions = mk('div', 'pe-actions');
  const save = btn('', 'pe-save', () => send('save'));
  const share = iconButton('Share file', 'M9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm12-7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM9 10.5 15 7M9 13.5l6 3.5', () => send('share'));
  const status = mk('p', 'pe-status');
  status.setAttribute('role', 'status');
  actions.append(save, share);
  dialog.append(header, formats, stage, pager, options, status, actions);
  const base = fileBase(plan);

  function showPage(index) {
    pageIndex = index;
    paint(canvas, pages[index], format, 2);
    position.textContent = (index + 1) + ' / ' + pages.length;
    prev.disabled = index === 0;
    next.disabled = index === pages.length - 1;
    stage.scrollTo(0, 0);
    const lines = pages[index].filter(item => item.type === 'text').map(item => item.text);
    canvas.setAttribute('aria-label', lines.join(', '));
    status.textContent = '';
  }

  function refresh() {
    for (const button of formats.children) {
      button.setAttribute('aria-pressed', String(button.dataset.format === format));
    }
    content = selectedContent(plan, include);
    pages = layout(content, format);
    pager.hidden = pages.length === 1;
    saveAll.hidden = format !== 'jpg';
    const oneOfMany = format === 'jpg' && pages.length > 1;
    const label = oneOfMany ? 'Save this image' : 'Save ' + format.toUpperCase();
    save.replaceChildren(svgEl(icons.download), label);
    share.setAttribute('aria-label', oneOfMany ? 'Share this image' : 'Share ' + format.toUpperCase());
    share.hidden = !canShare(new File([' '], base + '.' + format, {type:mime[format]}));
    showPage(0);
  }

  async function send(action) {
    if (busy) return;
    busy = true;
    const selected = format;
    const index = pageIndex;
    const sheets = pages;
    const imageName = i => base + (sheets.length > 1 ? '-' + String(i + 1).padStart(2, '0') : '') + '.jpg';
    const controls = dialog.querySelectorAll('button:enabled, input:enabled');
    for (const control of controls) control.disabled = true;
    status.textContent = 'Preparing ' + selected.toUpperCase() + '…';
    try {
      let blob;
      let filename = base + '.' + selected;
      if (action === 'all') {
        const entries = [];
        for (const [i, sheet] of sheets.entries()) {
          if (!dialog.open) return;
          status.textContent = 'Preparing image ' + (i + 1) + ' of ' + sheets.length + '…';
          const image = await jpeg(sheet, 'jpg');
          entries.push([imageName(i), new Uint8Array(await image.arrayBuffer())]);
        }
        blob = zip(entries, mime.zip);
        filename = base + '.zip';
      } else if (selected === 'docx') {
        blob = makeDocx(content);
      } else if (selected === 'pdf') {
        blob = await makePdf(sheets);
      } else {
        blob = await jpeg(sheets[index], selected);
        filename = imageName(index);
      }
      if (!dialog.open) return;
      const file = new File([blob], filename, {type:blob.type});
      if (action === 'share') {
        if (!canShare(file)) throw Error('Save the file to share it from your device.');
        await navigator.share({files:[file]});
      } else {
        await download(file);
      }
      status.textContent = '';
    } catch (error) {
      status.textContent = error.name === 'AbortError' ? '' : error.message || 'Could not export this plan. Try again.';
    } finally {
      for (const control of controls) control.disabled = false;
      busy = false;
    }
  }

  refresh();
  dialog.addEventListener('close', () => {
    canvas.width = canvas.height = 0;
    dialog.remove();
  }, {once:true});
  document.body.append(dialog);
  dialog.showModal();
}
