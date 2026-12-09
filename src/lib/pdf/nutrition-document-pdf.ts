import {
  CAPO_DOCUMENT_LOGO_HEIGHT,
  CAPO_DOCUMENT_LOGO_WIDTH,
  getCapoDocumentLogoJpeg,
} from './capo-document-brand'

/** Apenas o Plano Alimentar usa este compositor. Relatórios e PDFs gerais permanecem intactos. */
type NutritionDocument = Readonly<Record<string, unknown>>
type TextLine = { text: string; x: number; y: number; size: number; bold: boolean; justify: number; color: string }
type Band = { x: number; y: number; width: number; height: number; fill: string }
type Page = { lines: TextLine[]; rules: number[]; bands: Band[] }
// Mesma paleta suave do PDF de Transporte homologado, sem dependência do seu gerador.
const INK = '0.12 0.19 0.23'
const BLUE = '0.85 0.93 0.98'
const GREEN = '0.88 0.95 0.86'
const PALE = '0.95 0.98 0.97'
const DARK_BLUE = '0.14 0.34 0.51'
const DARK_GREEN = '0.16 0.36 0.26'
const JULIANA_PROFESSIONAL_ID = 'a15e4860-82be-44cf-965c-2d76fb66c062'
const PAGE_WIDTH = 595
const LEFT = 55
const RIGHT = 540
const CONTENT_WIDTH = RIGHT - LEFT
const BODY_SIZE = 11.25
const BODY_LEADING = 17
const BODY_MIN_Y = 82
const HELVETICA_ASCII = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584] as const
const WIDE = new Set('MW@%')
const winAnsiExtra: Record<string, string> = {
  '–': '-', '—': '-', '“': '"', '”': '"', '‘': "'", '’': "'", '•': '*',
  '→': '>', ' ': ' ', ' ': ' ', '−': '-', '…': '...', 'º': 'º', 'ª': 'ª',
}
function printable(text: string): string {
  return Array.from(text.normalize('NFC')).map((character) => {
    if (character in winAnsiExtra) return winAnsiExtra[character]
    const cp = character.codePointAt(0) ?? 0
    if (cp >= 32 && cp <= 255) return character
    return '?'
  }).join('')
}
function glyphWidth(character: string): number {
  const code = character.charCodeAt(0)
  if (code >= 32 && code <= 126) return HELVETICA_ASCII[code - 32]
  if (code === 32 || code === 160) return 278
  if ('áàâãäåÁÀÂÃÄÅ'.includes(character)) return character === character.toUpperCase() ? 667 : 556
  if ('éèêëÉÈÊË'.includes(character)) return character === character.toUpperCase() ? 667 : 556
  if ('íìîïÍÌÎÏ'.includes(character)) return character === character.toUpperCase() ? 278 : 222
  if ('óòôõöÓÒÔÕÖ'.includes(character)) return character === character.toUpperCase() ? 778 : 556
  if ('úùûüÚÙÛÜ'.includes(character)) return character === character.toUpperCase() ? 722 : 556
  if ('çÇ'.includes(character)) return character === 'Ç' ? 722 : 500
  if ('ñÑ'.includes(character)) return character === 'Ñ' ? 722 : 556
  if (character === 'ª' || character === 'º') return 370
  return WIDE.has(character) ? 780 : 556
}
function width(text: string, size: number): number {
  return Array.from(printable(text)).reduce((sum, character) => sum + glyphWidth(character), 0) * size / 1000
}
function encode(text: string): Uint8Array {
  // Estrutura PDF mantém CR/LF e separadores de objetos/streams sem normalização.
  // Só o conteúdo textual de Tj passa por printable()/pdfEscape().
  return Uint8Array.from(Array.from(text).map(c => c.charCodeAt(0) & 255))
}
function concat(parts: readonly Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let offset = 0
  for (const part of parts) { output.set(part, offset); offset += part.length }
  return output
}
function pdfEscape(value: string): string {
  return printable(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}
function value(record: NutritionDocument | null, key: string): string {
  const field = record?.[key]
  return typeof field === 'string' ? field.trim() : ''
}
function date(valueToFormat: unknown): string {
  const value = typeof valueToFormat === 'string' ? new Date(valueToFormat) : new Date()
  return Number.isFinite(value.getTime())
    ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(value)
    : 'Data não informada'
}
const sectionLabels = [
  ['breakfast','CAFÉ DA MANHÃ'], ['lunch','ALMOÇO'],
  ['dessert_lunch','SOBREMESA (ALMOÇO)'], ['snack','LANCHE DA TARDE'],
  ['dinner','JANTAR'], ['dessert_dinner','SOBREMESA (JANTAR)'],
  ['hydration','HIDRATAÇÃO'], ['nutritional_supplement','SUPLEMENTAÇÃO NUTRICIONAL'],
  ['other_guidance','OUTRAS ORIENTAÇÕES'],
  ['oncology_guidance','ORIENTAÇÕES NUTRICIONAIS EM TRATAMENTO ONCOLÓGICO'],
  ['additional_notes','OBSERVAÇÕES COMPLEMENTARES'],
] as const

/** A última linha e cada quebra de linha intencional não recebem justificação. */
export function layoutNutritionParagraph(text: string, maxWidth = CONTENT_WIDTH, size = BODY_SIZE) {
  const result: { text: string; justified: boolean; wordSpacing: number }[] = []
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean)
    if (!words.length) { result.push({ text: '', justified: false, wordSpacing: 0 }); continue }
    let current: string[] = []
    let currentWidth = 0
    function flush(last: boolean) {
      if (!current.length) return
      const line = current.join(' ')
      const gaps = current.length - 1
      const spacing = gaps > 0 ? (maxWidth - width(line, size)) / gaps : 0
      // Evita enormes espaços em linhas com poucas palavras.
      const justified = !last && gaps >= 3 && spacing >= 0 && spacing <= 9.5
      result.push({ text: line, justified, wordSpacing: justified ? spacing : 0 })
      current = []
      currentWidth = 0
    }
    // Break exceptionally long unspaced text without dropping characters.
    const wrappedWords = words.flatMap(word => {
      if (width(word, size) <= maxWidth) return [word]
      const pieces: string[] = []
      let piece = ''
      let pieceWidth = 0
      for (const character of Array.from(word)) {
        const characterWidth = width(character, size)
        if (piece && pieceWidth + characterWidth > maxWidth) {
          pieces.push(piece)
          piece = ''
          pieceWidth = 0
        }
        piece += character
        pieceWidth += characterWidth
      }
      if (piece) pieces.push(piece)
      return pieces
    })
    for (const word of wrappedWords) {
      if (!current.length) {
        current.push(word)
        currentWidth = width(word, size)
      } else if (currentWidth + width(' ' + word, size) <= maxWidth) {
        current.push(word)
        currentWidth += width(' ' + word, size)
      } else {
        flush(false)
        current.push(word)
        currentWidth = width(word, size)
      }
    }
    flush(true)
  }
  return result
}

function layoutPages(document: NutritionDocument): Page[] {
  const pages: Page[] = [{ lines: [], rules: [], bands: [] }]
  let page = pages[0]
  let y = 707
  function newPage() {
    page = { lines: [], rules: [], bands: [] }
    pages.push(page)
    y = 717
  }
  function need(points: number) {
    if (y - points < BODY_MIN_Y) newPage()
  }
  function line(text: string, size = BODY_SIZE, bold = false, x = LEFT, spacing = 0, leading = BODY_LEADING, color = INK) {
    need(leading)
    page.lines.push({ text, x, y, size, bold, justify: spacing, color })
    y -= leading
  }
  function gap(n = 9) { y -= n }
  function rule() {
    need(13)
    page.rules.push(y)
    y -= 13
  }
  function center(text: string, size = BODY_SIZE, bold = false, leading = BODY_LEADING, color = INK) {
    line(text, size, bold, Math.max(LEFT, (PAGE_WIDTH - width(text, size) * (bold ? 1.035 : 1)) / 2), 0, leading, color)
  }
  function heading(text: string, fill: string, color: string, size = 12) {
    const lines = layoutNutritionParagraph(text, CONTENT_WIDTH - 24, size)
    for (const item of lines) {
      need(34)
      page.bands.push({ x: LEFT, y: y - 8, width: CONTENT_WIDTH, height: 25, fill })
      center(item.text, size, true, 32, color)
    }
  }
  function paragraph(text: string) {
    for (const item of layoutNutritionParagraph(text)) {
      if (!item.text) { gap(7); continue }
      line(item.text, BODY_SIZE, false, LEFT, item.wordSpacing, BODY_LEADING)
    }
  }
  const snapshot = document.plan_snapshot && typeof document.plan_snapshot === 'object'
    ? document.plan_snapshot as NutritionDocument : null
  const name = value(document, 'author_name') || 'Nutricionista responsável'
  const registration = value(document, 'author_registration')
  const isJuliana = value(document, 'professional_id') === JULIANA_PROFESSIONAL_ID
  const title = value(snapshot, 'document_title') || 'PLANO ALIMENTAR ORAL'
  heading(title.toUpperCase(), PALE, DARK_BLUE, 15)
  gap(6)
  heading('IDENTIFICAÇÃO DO PACIENTE', BLUE, DARK_BLUE)
  paragraph('Paciente: ' + (value(document, 'patient_name') || 'Não informado'))
  const number = value(document, 'patient_number')
  const cms = value(document, 'cms')
  if (number || cms) paragraph([number ? 'Nº CAPO: ' + number : '', cms ? 'CMS: ' + cms : ''].filter(Boolean).join('   ·   '))
  line('Pouso Alegre/MG, ' + date(document.created_at), 10.4, false)
  gap(12)
  for (const [key, label] of sectionLabels) {
    const content = value(snapshot, key)
    if (!content) continue
    // A faixa e a primeira linha do conteúdo permanecem juntas.
    need(54)
    heading(label, GREEN, DARK_GREEN, 11.6)
    paragraph(content)
    gap(12)
  }
  // Autoria somente no final. A qualificação específica depende do ID
  // persistido do autor do documento, não do nome digitado nem de dados de paciente.
  const authorLines = layoutNutritionParagraph(name, CONTENT_WIDTH - 24, 11.5)
  const registrationLabel = registration
    ? (isJuliana ? (/^CRN\b/i.test(registration) ? registration : 'CRN: ' + registration)
      : 'Registro profissional: ' + registration)
    : ''
  const registrationLines = registrationLabel ? layoutNutritionParagraph(registrationLabel, CONTENT_WIDTH - 24, 10.4) : []
  need(33 + authorLines.length * 19 + 18 + registrationLines.length * 18)
  gap(9)
  rule()
  for (const item of authorLines) center(item.text, 11.5, true, 19, DARK_BLUE)
  center(isJuliana ? 'Nutricionista Oncológica e Paliativista' : 'Nutricionista', 11, false, 18)
  for (const item of registrationLines) center(item.text, 10.4, false, 18)
  return pages
}

export type NutritionPdfMunicipalLogo = Readonly<{ bytes: Uint8Array; width: number; height: number }>

/** Opção restrita ao fluxo Estomaterapia. A emissão CAPO sem opções fica inalterada. */
export function buildNutritionDocumentPdf(document: NutritionDocument, municipalLogo?: NutritionPdfMunicipalLogo): Blob {
  const pages = layoutPages(document)
  const generatedAt = new Date().toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hour12: false,
  }).replace(',', ' às')
  const logo = municipalLogo?.bytes ?? getCapoDocumentLogoJpeg()
  const logoWidth = municipalLogo?.width ?? CAPO_DOCUMENT_LOGO_WIDTH
  const logoPixelsHeight = municipalLogo?.height ?? CAPO_DOCUMENT_LOGO_HEIGHT
  const displayWidth = municipalLogo ? 190 : 505
  const logoHeight = displayWidth * logoPixelsHeight / logoWidth
  const pageIds = pages.map((_, i) => 6 + 2 * i)
  const objects: Uint8Array[] = [
    encode('<< /Type /Catalog /Pages 2 0 R >>'),
    encode('<< /Type /Pages /Kids [' + pageIds.map(id => id + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>'),
    encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    encode('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
    concat([
      encode('<< /Type /XObject /Subtype /Image /Width ' + logoWidth +
        ' /Height ' + logoPixelsHeight +
        ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + logo.length + ' >>\nstream\n'),
      logo, encode('\nendstream'),
    ]),
  ]
  pages.forEach((page, index) => {
    const lines = page.lines.map(item => {
      // Tw altera de fato a distância entre as palavras no próprio PDF.
      const spacing = item.justify ? item.justify.toFixed(3) : '0'
      const font = item.bold ? 'F2' : 'F1'
      return 'BT\n/' + font + ' ' + item.size + ' Tf\n' + item.color + ' rg\n' +
        '1 0 0 1 ' + item.x.toFixed(2) + ' ' + item.y.toFixed(2) + ' Tm\n' +
        spacing + ' Tw\n(' + pdfEscape(item.text) + ') Tj\n0 Tw\nET\n'
    }).join('')
    const bands = page.bands.map(b => 'q\n' + b.fill + ' rg\n' +
      '0.75 0.86 0.84 RG\n0.5 w\n' + [b.x, b.y, b.width, b.height].join(' ') + ' re B\nQ\n').join('')
    const rules = page.rules.map(y => '0.66 0.72 0.78 RG\n0.6 w\n55 ' + y + ' m\n540 ' + y + ' l\nS\n').join('')
    const footer = 'Página ' + (index + 1) + ' de ' + pages.length
    const content = [
      municipalLogo
        ? 'q\n' + displayWidth + ' 0 0 ' + logoHeight.toFixed(2) +
          ' ' + ((PAGE_WIDTH - displayWidth) / 2).toFixed(2) + ' 745 cm\n/Logo Do\nQ\n'
        : 'q\n505 0 0 ' + logoHeight.toFixed(2) + ' 45 745 cm\n/Logo Do\nQ\n',
      municipalLogo ? '' :
        'q\n1 1 1 rg\n220 789 158 31 re f\nQ\nBT\n/F1 8 Tf\n0 0.27 0.53 rg\n241 807 Td\n(CENTRO DE APOIO AO) Tj\n0 -11 Td\n(PACIENTE ONCOLÓGICO) Tj\nET\n',
      bands, lines, rules,
      'q\n0.80 0.89 0.89 RG\n0.5 w\n55 45 m 540 45 l S\nQ\n',
      'BT\n/F1 8.5 Tf\n0.39 0.45 0.5 rg\n1 0 0 1 55 34 Tm\n(' + pdfEscape('Documento gerado em: ' + generatedAt) + ') Tj\nET\n',
      'BT\n/F1 8.5 Tf\n0.39 0.45 0.5 rg\n1 0 0 1 483 34 Tm\n(' + pdfEscape(footer) + ') Tj\nET\n',
    ].join('')
    const stream = encode(content)
    const contentId = pageIds[index] + 1
    objects.push(encode('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /ProcSet [/PDF /Text /ImageC] /Font << /F1 3 0 R /F2 4 0 R >> /XObject << /Logo 5 0 R >> >> /Contents ' + contentId + ' 0 R >>'))
    objects.push(concat([encode('<< /Length ' + stream.length + ' >>\nstream\n'), stream, encode('\nendstream')]))
  })
  const chunks: Uint8Array[] = [encode('%PDF-1.4\n')]
  const offsets = [0]
  let offset = chunks[0].length
  for (let i = 0; i < objects.length; i++) {
    offsets.push(offset)
    const part = concat([encode((i + 1) + ' 0 obj\n'), objects[i], encode('\nendobj\n')])
    chunks.push(part); offset += part.length
  }
  chunks.push(encode('xref\n0 ' + (objects.length + 1) + '\n0000000000 65535 f \n' +
    offsets.slice(1).map(position => String(position).padStart(10, '0') + ' 00000 n \n').join('') +
    'trailer\n<< /Size ' + (objects.length + 1) + ' /Root 1 0 R >>\nstartxref\n' + offset + '\n%%EOF\n'))
  return new Blob([concat(chunks)], { type: 'application/pdf' })
}
