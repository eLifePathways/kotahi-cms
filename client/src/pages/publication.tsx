import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { Link, useParams } from 'wouter'
import { useQuery } from '@tanstack/react-query'
import { format, isValid, parseISO } from 'date-fns'
import {
  ArrowLeft,
  Download,
  ExternalLink,
  History,
  ListTree,
  Mail,
} from 'lucide-react'
import { KotahiAuthor, KotahiReviewField } from '@shared/schema'
import { authorName, getValueFromReviewField } from '@shared/utils'
import { useTRPC, type RouterOutputs } from '@/utils/trpc'
import { useGroup } from '@/hooks/use-group'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SafeHtml, sanitizeHtml } from '@/components/ui/safe-html'
import { prepareManuscript } from '@/lib/manuscript'
import ArticleBody from '@/components/publication/article-body'
import TableOfContents, {
  scrollToId,
  useActiveSection,
  type TocItem,
} from '@/components/publication/table-of-contents'
import ReviewField from '../components/sections/review-field-section'
import NotFound from './not-found'

type Review = RouterOutputs['publicationAndReviews']['reviews'][number]
type Version = RouterOutputs['publicationAndReviews']['versions'][number]

const versionHref = (shortId: number, versionNumber: number, latest: number) =>
  versionNumber === latest
    ? `/publications/${shortId}`
    : `/publications/${shortId}/versions/${versionNumber}`

// Select-style fields store option values; show their labels where we can.
const getFieldContent = (reviewField: KotahiReviewField): string => {
  const options = Array.isArray(reviewField.field?.options)
    ? (reviewField.field.options as { value?: unknown; label?: unknown }[])
    : []

  const values = getValueFromReviewField(reviewField)
    .map(value => {
      const option = options.find(o => o?.value === value)
      return typeof option?.label === 'string' ? option.label : value
    })
    .filter(value => typeof value === 'string' && value.trim() !== '')

  if (values.length) return values.join(', ')

  return typeof reviewField.text === 'string' ? reviewField.text.trim() : ''
}

const byCreated = (a: Review, b: Review) =>
  new Date(a.created ?? 0).getTime() - new Date(b.created ?? 0).getTime()

// Titles arrive as Wax HTML wrapped in a paragraph; keep only the inline part
// so it can sit inside the <h1>.
const inlineHtml = (html: string) => html.replace(/<\/?p\b[^>]*>/gi, ' ').trim()

const pdfFileName = (title: string, shortId: number, version?: number) => {
  const text = new DOMParser().parseFromString(title, 'text/html').body
    .textContent
  const name = (text ?? '')
    .replace(/[\\/:*?"<>|\s]+/g, ' ')
    .trim()
    .slice(0, 150)
    .trim()

  const suffix = version ? ` (version ${version})` : ''

  return `${name || `Publication ${shortId}`}${suffix}.pdf`
}

const formatDate = (value: string | Date | null | undefined) => {
  if (!value) return null
  const date = value instanceof Date ? value : parseISO(value)
  return isValid(date) ? format(date, 'd MMMM yyyy') : null
}

const ReviewFields = ({ review }: { review: Review }) => {
  const fields = (review.jsonData ?? [])
    .map(field => ({
      title: field.fieldTitle,
      content: getFieldContent(field),
    }))
    .filter(({ content }) => content !== '')

  if (!fields.length) {
    return <p className="text-muted-foreground">No content.</p>
  }

  return (
    <>
      {fields.map(({ content, title }, index) => (
        <ReviewField
          key={`${title}-${index}`}
          title={title}
          content={content}
        />
      ))}
    </>
  )
}

const orcidUrl = (orcid: string) =>
  /^https?:\/\//.test(orcid) ? orcid : `https://orcid.org/${orcid}`

const OrcidIcon = () => (
  <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true">
    <circle cx="12" cy="12" r="12" fill="#a6ce39" />
    <text
      x="12"
      y="16"
      fill="#fff"
      fontFamily="Arial, sans-serif"
      fontSize="11"
      fontWeight="700"
      textAnchor="middle"
    >
      iD
    </text>
  </svg>
)

const Authors = ({ authors }: { authors: KotahiAuthor[] }) => {
  const affiliations: string[] = []

  // Number only the affiliations of authors who are listed.
  const people = authors
    .filter(author => authorName(author))
    .map(author => {
      const rors = Array.isArray(author.ror)
        ? author.ror
        : author.ror
          ? [author.ror]
          : []

      const numbers = rors
        .filter(ror => ror?.label)
        .map(({ label }) => {
          if (!affiliations.includes(label)) affiliations.push(label)
          return affiliations.indexOf(label) + 1
        })

      return { author, name: authorName(author), numbers }
    })

  if (!people.length) return null

  return (
    <div className="mt-4">
      <ul
        aria-label="Authors"
        className="flex flex-wrap gap-x-1.5 gap-y-1 text-base leading-relaxed text-foreground/90"
      >
        {people.map(({ author, name, numbers }, index) => (
          <li key={author.id ?? index} className="flex items-center">
            {name}
            {numbers.length > 0 && (
              <sup className="ml-0.5 text-xs">{numbers.join(',')}</sup>
            )}
            {author.orcid && (
              <a
                href={orcidUrl(author.orcid)}
                target="_blank"
                rel="noopener noreferrer"
                title={author.orcid}
                aria-label={`ORCID iD of ${name}`}
                className="ml-1.5 rounded-full"
              >
                <OrcidIcon />
              </a>
            )}
            {author.email && (
              <a
                href={`mailto:${author.email}`}
                title={author.email}
                aria-label={`Email ${name}`}
                className="ml-1.5 text-link hover:text-primary"
              >
                <Mail className="size-4" />
              </a>
            )}
            {index < people.length - 1 && <span aria-hidden="true">,</span>}
          </li>
        ))}
      </ul>
      {affiliations.length > 0 && (
        <ol
          aria-label="Affiliations"
          className="mt-2 space-y-0.5 text-sm text-muted-foreground"
        >
          {affiliations.map((label, index) => (
            <li key={label}>
              <sup className="mr-1">{index + 1}</sup>
              {label}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const ReviewsAndDecisions = ({
  decisions,
  peerReviews,
}: {
  decisions: Review[]
  peerReviews: Review[]
}) => {
  return (
    <>
      {!peerReviews.length && !decisions.length && (
        <p className="mb-10 text-muted-foreground">No reviews yet.</p>
      )}

      {peerReviews.length > 0 && (
        <Section
          id="peer-reviews"
          title={peerReviews.length > 1 ? 'Peer reviews' : 'Peer review'}
        >
          <div className="space-y-6">
            {peerReviews.map((review, index) => (
              <article
                key={review.id}
                id={`review-${index + 1}`}
                className="scroll-mt-6 rounded-lg border border-border bg-card p-6 shadow-xs"
              >
                <h3 className="mb-5 flex items-center gap-3 font-heading text-lg font-semibold text-foreground">
                  <span className="flex size-7 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                    {index + 1}
                  </span>
                  Review {index + 1}
                </h3>
                <ReviewFields review={review} />
              </article>
            ))}
          </div>
        </Section>
      )}

      {decisions.length > 0 && (
        <Section
          id="decision"
          title={decisions.length > 1 ? 'Decisions' : 'Decision'}
        >
          <div className="space-y-6">
            {decisions.map(decision => (
              <article
                key={decision.id}
                className="rounded-lg border border-border border-l-4 border-l-primary bg-card p-6 shadow-xs"
              >
                <ReviewFields review={decision} />
              </article>
            ))}
          </div>
        </Section>
      )}
    </>
  )
}

const VersionList = ({
  current,
  shortId,
  versions,
}: {
  current: number
  shortId: number
  versions: Version[]
}) => {
  const latest = versions[versions.length - 1]?.versionNumber ?? current

  return (
    <ol className="space-y-1 text-sm">
      {[...versions].reverse().map(({ publicationDate, versionNumber }) => {
        const isCurrent = versionNumber === current

        return (
          <li key={versionNumber}>
            <Link
              href={versionHref(shortId, versionNumber, latest)}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                '-mx-2 flex items-baseline justify-between gap-3 rounded px-2 py-1 transition-colors',
                isCurrent
                  ? 'bg-primary/10 font-semibold text-foreground'
                  : 'text-muted-foreground hover:text-primary',
              )}
            >
              <span>Version {versionNumber}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {formatDate(publicationDate)}
              </span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}

const Section = ({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: ReactNode
}) => (
  <section id={id} className="scroll-mt-6 border-t border-border pt-8 pb-10">
    <h2 className="mb-6 font-heading text-2xl font-bold text-primary">
      {title}
    </h2>
    {children}
  </section>
)

const PublicationSkeleton = () => (
  <div className="container mx-auto px-4 py-8 lg:py-12">
    <Skeleton className="mb-6 h-4 w-32 bg-muted" />
    <Skeleton className="mb-3 h-9 w-3/4 bg-muted" />
    <Skeleton className="mb-4 h-9 w-1/2 bg-muted" />
    <Skeleton className="mb-10 h-4 w-2/5 bg-muted" />
    <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
      <div className="hidden space-y-3 lg:block">
        <Skeleton className="h-4 w-24 bg-muted" />
        <Skeleton className="h-4 w-32 bg-muted" />
        <Skeleton className="mt-6 h-4 w-40 bg-muted" />
        <Skeleton className="h-4 w-36 bg-muted" />
        <Skeleton className="h-4 w-28 bg-muted" />
      </div>
      <div className="space-y-3">
        <Skeleton className="mb-4 h-7 w-40 bg-muted" />
        <Skeleton className="h-4 w-full bg-muted" />
        <Skeleton className="h-4 w-full bg-muted" />
        <Skeleton className="h-4 w-5/6 bg-muted" />
        <Skeleton className="h-4 w-4/6 bg-muted" />
      </div>
    </div>
  </div>
)

const PublicationPage = () => {
  const { shortId, version } = useParams<{
    shortId: string
    version?: string
  }>()
  const trpc = useTRPC()
  const { id: groupId, showReviewsLast } = useGroup()
  const mobileTocRef = useRef<HTMLDetailsElement>(null)

  const { data, isLoading } = useQuery(
    trpc.publicationAndReviews.queryOptions({
      groupId,
      shortId: Number(shortId),
      version: version ? Number(version) : undefined,
    }),
  )

  const publication = data?.publication

  const manuscript = useMemo(
    () => prepareManuscript(publication?.manuscriptText ?? ''),
    [publication?.manuscriptText],
  )

  const { peerReviews, decisions } = useMemo(() => {
    const sorted = [...(data?.reviews ?? [])].sort(byCreated)
    return {
      peerReviews: sorted.filter(review => !review.isDecision),
      decisions: sorted.filter(review => review.isDecision),
    }
  }, [data?.reviews])

  const tocItems = useMemo(() => {
    if (!publication) return []
    const items: TocItem[] = []

    if (publication.abstract) items.push({ id: 'abstract', label: 'Abstract' })

    const reviewItems: TocItem[] = []

    if (peerReviews.length) {
      reviewItems.push({
        id: 'peer-reviews',
        label: peerReviews.length > 1 ? 'Peer reviews' : 'Peer review',
        children:
          peerReviews.length > 1
            ? peerReviews.map((_, index) => ({
                id: `review-${index + 1}`,
                label: `Review ${index + 1}`,
              }))
            : undefined,
      })
    }

    if (decisions.length) {
      reviewItems.push({
        id: 'decision',
        label: decisions.length > 1 ? 'Decisions' : 'Decision',
      })
    }

    if (!showReviewsLast) items.push(...reviewItems)

    if (manuscript.html.trim()) {
      const children: TocItem[] = []
      for (const heading of manuscript.headings) {
        const item = { id: heading.id, label: heading.text }
        const parent = children[children.length - 1]
        if (heading.level === 2 && parent) {
          parent.children = [...(parent.children ?? []), item]
        } else {
          children.push(item)
        }
      }
      items.push({ id: 'full-text', label: 'Full text', children })
    }

    if (showReviewsLast) items.push(...reviewItems)

    return items
  }, [publication, peerReviews, decisions, manuscript, showReviewsLast])

  const activeId = useActiveSection(tocItems)

  // Honour a #section in the URL once the content is on the page.
  useEffect(() => {
    if (!data) return
    const id = decodeURIComponent(window.location.hash.slice(1))
    if (id) requestAnimationFrame(() => scrollToId(id))
  }, [data])

  if (isLoading) return <PublicationSkeleton />
  if (!data || !publication) return <NotFound />

  const {
    abstract,
    authors,
    kotahiShortId,
    link,
    pdfUrl,
    title,
    year,
    publicationDate,
    versionNumber,
  } = publication
  const published = formatDate(publicationDate)

  const { versions } = data
  const latestVersion =
    versions[versions.length - 1]?.versionNumber ?? versionNumber
  const hasVersions = versions.length > 1

  const versionList = hasVersions && (
    <VersionList
      current={versionNumber}
      shortId={kotahiShortId}
      versions={versions}
    />
  )

  const articleButtons = (pdfUrl || link) && (
    <div className="flex flex-wrap gap-2">
      {pdfUrl && (
        <Button asChild variant="outline" size="sm">
          <a
            href={pdfUrl}
            download={pdfFileName(
              title,
              kotahiShortId,
              hasVersions ? versionNumber : undefined,
            )}
          >
            Download PDF <Download />
          </a>
        </Button>
      )}
      {link && (
        <Button asChild variant="outline" size="sm">
          <a href={link} target="_blank" rel="noopener noreferrer">
            View source article <ExternalLink />
          </a>
        </Button>
      )}
    </div>
  )

  return (
    <div className="container mx-auto px-4 py-8 lg:py-12">
      <Link
        href="/publications"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="size-4" /> All publications
      </Link>

      <header className="mt-6 mb-10 max-w-4xl">
        <h1
          className="font-heading text-3xl font-bold leading-tight text-foreground md:text-4xl"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(inlineHtml(title)) }}
        />
        <Authors authors={authors} />
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3 text-sm text-muted-foreground">
          <span>
            Published{' '}
            {published ? (
              <time dateTime={publicationDate}>{published}</time>
            ) : (
              year
            )}
          </span>
          {hasVersions && (
            <span>
              Version {versionNumber} of {versions.length}
            </span>
          )}
          {peerReviews.length > 0 && (
            <span>
              {peerReviews.length}{' '}
              {peerReviews.length > 1 ? 'peer reviews' : 'peer review'}
            </span>
          )}
          {articleButtons && <div className="lg:hidden">{articleButtons}</div>}
        </div>
        {versionNumber !== latestVersion && (
          <p
            role="note"
            className="mt-6 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-border bg-muted/60 px-4 py-3 text-sm text-foreground"
          >
            <History className="size-4 shrink-0 text-primary" />
            This is an earlier version of this article.
            <Link
              href={versionHref(kotahiShortId, latestVersion, latestVersion)}
              className="font-semibold text-link hover:underline"
            >
              Read the latest version
            </Link>
          </p>
        )}
      </header>

      <div className="lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-12">
        <aside className="hidden lg:block">
          <div className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto pb-6">
            <dl className="mb-6 space-y-1 text-sm">
              <dt className="font-semibold text-foreground">Published</dt>
              <dd className="text-muted-foreground">{published ?? year}</dd>
            </dl>
            {versionList && (
              <div className="mb-6">
                <h2 className="mb-2 text-sm font-semibold text-foreground">
                  Versions
                </h2>
                {versionList}
              </div>
            )}
            {articleButtons && <div className="mb-8">{articleButtons}</div>}
            {tocItems.length > 0 && (
              <>
                <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Contents
                </h2>
                <TableOfContents items={tocItems} activeId={activeId} />
              </>
            )}
          </div>
        </aside>

        <div className="min-w-0 max-w-[52rem]">
          {versionList && (
            <details className="group mb-4 rounded-lg border border-border bg-muted/50 lg:hidden">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <History className="size-4 text-primary" />
                Versions
                <span className="ml-auto text-muted-foreground transition-transform group-open:rotate-180">
                  ▾
                </span>
              </summary>
              <div className="px-4 pb-4">{versionList}</div>
            </details>
          )}
          {tocItems.length > 0 && (
            <details
              ref={mobileTocRef}
              className="group mb-8 rounded-lg border border-border bg-muted/50 lg:hidden"
            >
              <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                <ListTree className="size-4 text-primary" />
                Contents
                <span className="ml-auto text-muted-foreground transition-transform group-open:rotate-180">
                  ▾
                </span>
              </summary>
              <div className="max-h-[60vh] overflow-y-auto px-4 pb-4">
                <TableOfContents
                  items={tocItems}
                  activeId={activeId}
                  onNavigate={() =>
                    mobileTocRef.current?.removeAttribute('open')
                  }
                />
              </div>
            </details>
          )}

          {abstract && (
            <section
              id="abstract"
              className="mb-10 scroll-mt-6 rounded-lg border border-border border-l-4 border-l-primary bg-muted/60 p-6 md:p-8"
            >
              <h2 className="mb-4 font-heading text-xl font-bold text-foreground">
                Abstract
              </h2>
              <SafeHtml html={abstract} className="article-body" />
            </section>
          )}

          {!showReviewsLast && (
            <ReviewsAndDecisions
              decisions={decisions}
              peerReviews={peerReviews}
            />
          )}

          {manuscript.html.trim() && (
            <Section id="full-text" title="Full text">
              <ArticleBody html={manuscript.html} />
            </Section>
          )}

          {showReviewsLast && (
            <ReviewsAndDecisions
              decisions={decisions}
              peerReviews={peerReviews}
            />
          )}
        </div>
      </div>
    </div>
  )
}

export default PublicationPage
