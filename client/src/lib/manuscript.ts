import { sanitizeHtml } from '@/components/ui/safe-html'

// Manuscript HTML comes from Kotahi (Wax, often converted from Word by
// XSweet). It has no heading ids, captions are separate "Table 1: …" /
// "Figure 1: …" paragraphs, header rows are bold <td>s rather than <th>s, and
// in-text links such as `#tbl-confirmatory` point at ids that no longer
// exist. `prepareManuscript` tidies that up for display, as the custom Flax
// templates do, and returns the headings for the table of contents.

export type ManuscriptHeading = {
  id: string
  text: string
  // 1 for h1/h2 (sections), 2 for h3 (subsections)
  level: 1 | 2
}

export type PreparedManuscript = {
  html: string
  headings: ManuscriptHeading[]
}

// Generated ids are prefixed so they can't clash with the page's own.
const ID_PREFIX = 'ms-'

const normaliseText = (text: string | null | undefined): string =>
  (text ?? '').replace(/\s+/g, ' ').trim()

const slugify = (text: string): string =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)

const captionPattern = (kind: 'Table' | 'Figure') =>
  kind === 'Table' ? /^Table\s*(\d+)/i : /^(?:Figure|Fig\.)\s*(\d+)/i

// A caption paragraph next to a table or figure, e.g. "Table 1: …".
const findCaption = (
  element: Element,
  kind: 'Table' | 'Figure',
): { paragraph: Element; number: string } | null => {
  const pattern = captionPattern(kind)
  // Figures are usually captioned below, tables above; check that side first.
  const candidates =
    kind === 'Figure'
      ? [element.nextElementSibling, element.previousElementSibling]
      : [element.previousElementSibling, element.nextElementSibling]

  for (const candidate of candidates) {
    if (candidate?.tagName !== 'P') continue
    const match = normaliseText(candidate.textContent).match(pattern)
    if (match) return { paragraph: candidate, number: match[1] }
  }

  return null
}

const prepareFigures = (doc: Document, usedIds: Set<string>) => {
  doc.querySelectorAll('figure').forEach((figure, index) => {
    let number = String(index + 1)

    if (!figure.querySelector('figcaption')) {
      const caption = findCaption(figure, 'Figure')

      if (caption) {
        const figcaption = doc.createElement('figcaption')
        figcaption.append(...Array.from(caption.paragraph.childNodes))
        figure.append(figcaption)
        caption.paragraph.remove()
        number = caption.number
      }
    }

    const id = `${ID_PREFIX}figure-${number}`
    if (!figure.id && !usedIds.has(id)) {
      figure.id = id
      usedIds.add(id)
    }

    figure.querySelectorAll('img').forEach(img => {
      if (!img.hasAttribute('alt')) img.setAttribute('alt', `Figure ${number}`)
    })
  })

  doc.querySelectorAll('img').forEach(img => {
    img.setAttribute('loading', 'lazy')
    img.setAttribute('decoding', 'async')
  })
}

const cellText = (cell: Element) => normaliseText(cell.textContent)

// Word tables mark their header row with bold text rather than <th>.
const isBoldRow = (row: HTMLTableRowElement): boolean => {
  const cells = Array.from(row.cells)
  if (!cells.length) return false

  return cells.every(cell => {
    const text = cellText(cell)
    if (!text) return true
    const bold = Array.from(cell.querySelectorAll('strong, b'))
      .map(cellText)
      .join(' ')
    return normaliseText(bold) === text
  })
}

const columnCount = (table: HTMLTableElement): number =>
  Math.max(
    0,
    ...Array.from(table.rows).map(row =>
      Array.from(row.cells).reduce((sum, cell) => sum + (cell.colSpan || 1), 0),
    ),
  )

const prepareTables = (doc: Document, usedIds: Set<string>) => {
  doc.querySelectorAll('table').forEach((table, index) => {
    const nested = Boolean(table.parentElement?.closest('table'))
    const columns = columnCount(table)
    const rows = Array.from(table.rows)

    if (!table.tHead && rows[0] && rows.length > 1 && isBoldRow(rows[0])) {
      rows[0].classList.add('ms-table-head-row')
    }

    // A single cell across the whole table groups the rows below it.
    rows.forEach(row => {
      if (
        columns > 1 &&
        row.cells.length === 1 &&
        row.cells[0].colSpan >= columns
      ) {
        row.classList.add('ms-table-group-row')
      }
    })

    if (nested) return

    const wrapper = doc.createElement('div')
    wrapper.className = 'ms-table-figure'
    table.replaceWith(wrapper)

    const caption = findCaption(wrapper, 'Table')
    const number = caption?.number ?? String(index + 1)

    if (caption) {
      caption.paragraph.classList.add('ms-table-caption')
      wrapper.append(caption.paragraph)
    }

    const scroller = doc.createElement('div')
    scroller.className = 'ms-table-scroll'
    scroller.tabIndex = 0
    scroller.setAttribute('role', 'region')
    scroller.setAttribute('aria-label', `Table ${number}`)
    scroller.append(table)
    wrapper.append(scroller)

    const id = `${ID_PREFIX}table-${number}`
    if (!usedIds.has(id)) {
      wrapper.id = id
      usedIds.add(id)
    }
  })
}

const prepareHeadings = (
  doc: Document,
  usedIds: Set<string>,
): { headings: ManuscriptHeading[]; all: { id: string; text: string }[] } => {
  const headings: ManuscriptHeading[] = []
  const all: { id: string; text: string }[] = []

  doc.querySelectorAll('h1, h2, h3, h4').forEach(heading => {
    const text = normaliseText(heading.textContent)
    if (!text) return

    if (!heading.id) {
      const base = `${ID_PREFIX}${slugify(text) || 'section'}`
      let id = base
      for (let n = 2; usedIds.has(id); n++) id = `${base}-${n}`
      heading.id = id
    }
    usedIds.add(heading.id)
    all.push({ id: heading.id, text })

    if (heading.tagName !== 'H4') {
      headings.push({
        id: heading.id,
        text,
        level: heading.tagName === 'H3' ? 2 : 1,
      })
    }
  })

  return { headings, all }
}

// Point dangling in-text links ("Table 2", "Appendix B") at what we can find.
const repairInternalLinks = (
  doc: Document,
  headings: { id: string; text: string }[],
) => {
  doc.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach(link => {
    const target = decodeURIComponent(link.getAttribute('href')!.slice(1))
    if (!target || doc.getElementById(target)) return

    const text = normaliseText(link.textContent)
    const numbered = text.match(/^(Table|Figure|Fig\.)\s*(\d+)/i)

    if (numbered) {
      const kind = numbered[1].toLowerCase() === 'table' ? 'table' : 'figure'
      const id = `${ID_PREFIX}${kind}-${numbered[2]}`
      if (doc.getElementById(id)) link.setAttribute('href', `#${id}`)
      return
    }

    if (text.length < 3) return
    const lower = text.toLowerCase()
    const heading = headings.find(h => h.text.toLowerCase().startsWith(lower))
    if (heading) link.setAttribute('href', `#${heading.id}`)
  })
}

export const prepareManuscript = (html: string): PreparedManuscript => {
  const clean = sanitizeHtml(html)

  if (typeof DOMParser === 'undefined') {
    return { html: clean, headings: [] }
  }

  const doc = new DOMParser().parseFromString(clean, 'text/html')
  const usedIds = new Set<string>()

  prepareFigures(doc, usedIds)
  prepareTables(doc, usedIds)
  const { headings, all } = prepareHeadings(doc, usedIds)
  repairInternalLinks(doc, all)

  return { html: doc.body.innerHTML, headings }
}
