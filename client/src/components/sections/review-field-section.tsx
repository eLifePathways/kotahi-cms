import { SafeHtml } from '@/components/ui/safe-html'

type ReviewFieldProps = {
  content: string
  title: string
}

const ReviewField = ({ content, title }: ReviewFieldProps) => {
  return (
    <div className="mb-5 last:mb-0">
      <h4 className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      <SafeHtml html={content} className="article-body article-body--compact" />
    </div>
  )
}

export default ReviewField
