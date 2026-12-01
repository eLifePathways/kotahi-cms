import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { cn } from '@/lib/utils'

export type TocItem = {
  id: string
  label: string
  children?: TocItem[]
}

// How far below the top of the viewport a section counts as the current one.
const ACTIVE_OFFSET = 120

const flatten = (items: TocItem[]): string[] =>
  items.flatMap(item => [item.id, ...flatten(item.children ?? [])])

const contains = (item: TocItem, id: string | null): boolean =>
  !!id &&
  (item.id === id || (item.children ?? []).some(child => contains(child, id)))

// The id of the last section whose heading has scrolled past the offset.
export const useActiveSection = (items: TocItem[]): string | null => {
  const ids = useMemo(() => flatten(items), [items])
  const [active, setActive] = useState<string | null>(ids[0] ?? null)

  useEffect(() => {
    if (!ids.length) return

    let frame = 0
    const update = () => {
      frame = 0
      let current: string | null = ids[0]

      for (const id of ids) {
        const element = document.getElementById(id)
        if (element && element.getBoundingClientRect().top <= ACTIVE_OFFSET) {
          current = id
        }
      }

      // At the very bottom, the last sections may never reach the offset.
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 2
      if (atBottom) current = ids[ids.length - 1]

      setActive(current)
    }

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)

    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [ids])

  return active
}

export const scrollToId = (id: string) => {
  const element = document.getElementById(id)
  if (!element) return

  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches
  element.scrollIntoView({
    behavior: reduceMotion ? 'auto' : 'smooth',
    block: 'start',
  })
  // Update the hash without a jump (and without wouter seeing a navigation).
  history.replaceState(history.state, '', `#${id}`)
}

type TableOfContentsProps = {
  items: TocItem[]
  activeId: string | null
  onNavigate?: () => void
  className?: string
}

const TableOfContents = ({
  items,
  activeId,
  onNavigate,
  className,
}: TableOfContentsProps) => {
  const onClick = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    event.preventDefault()
    scrollToId(id)
    onNavigate?.()
  }

  const renderItems = (list: TocItem[], depth: number) => (
    <ul className={cn('space-y-0.5', depth > 0 && 'mt-0.5 mb-1')}>
      {list.map(item => {
        const isActive = item.id === activeId
        const isOpen = depth === 0 || contains(item, activeId)
        const hasChildren = !!item.children?.length

        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              onClick={event => onClick(event, item.id)}
              aria-current={isActive ? 'location' : undefined}
              className={cn(
                '-ml-px block border-l-2 py-1 pr-2 text-sm leading-snug transition-colors',
                depth === 0 && 'pl-4',
                depth === 1 && 'pl-7',
                depth >= 2 && 'pl-10 text-[0.8125rem]',
                isActive
                  ? 'border-primary font-semibold text-primary'
                  : contains(item, activeId)
                    ? 'border-transparent font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
              )}
            >
              {item.label}
            </a>
            {hasChildren && isOpen && renderItems(item.children!, depth + 1)}
          </li>
        )
      })}
    </ul>
  )

  return (
    <nav aria-label="Table of contents" className={className}>
      <div className="border-l border-border">{renderItems(items, 0)}</div>
    </nav>
  )
}

export default TableOfContents
