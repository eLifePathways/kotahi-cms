import { useState, type MouseEvent } from 'react'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { scrollToId } from './table-of-contents'

type ArticleBodyProps = {
  // Already sanitised, e.g. by `prepareManuscript` or `sanitizeHtml`
  html: string
  className?: string
}

type Zoomed = { src: string; alt: string }

const ArticleBody = ({ html, className }: ArticleBodyProps) => {
  const [zoomed, setZoomed] = useState<Zoomed | null>(null)

  const onClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement

    const link = target.closest<HTMLAnchorElement>('a[href^="#"]')
    if (link) {
      const id = decodeURIComponent(link.getAttribute('href')!.slice(1))
      if (id && document.getElementById(id)) {
        event.preventDefault()
        scrollToId(id)
      }
      return
    }

    if (target instanceof HTMLImageElement && !target.closest('a')) {
      setZoomed({ src: target.currentSrc || target.src, alt: target.alt })
    }
  }

  return (
    <>
      <div
        className={cn('article-body', className)}
        onClick={onClick}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      <Dialog open={!!zoomed} onOpenChange={open => !open && setZoomed(null)}>
        <DialogContent className="max-w-[min(96vw,80rem)] p-4 sm:p-6">
          <DialogTitle className="pr-8 text-base">
            {zoomed?.alt || 'Image'}
          </DialogTitle>
          {zoomed && (
            <div className="max-h-[80vh] overflow-auto">
              <img
                src={zoomed.src}
                alt={zoomed.alt}
                className="mx-auto h-auto max-w-full"
              />
            </div>
          )}
          {zoomed && (
            <a
              href={zoomed.src}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-link underline underline-offset-2"
            >
              Open image in a new tab
            </a>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

export default ArticleBody
