import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useToast } from '@/hooks/use-toast'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import {
  AlertCircle,
  ExternalLink,
  Loader2,
  Pencil,
  RefreshCw,
} from 'lucide-react'
import { useTRPC } from '@/utils/trpc'
import { useGroup } from '@/hooks/use-group'
import { formatAuthorNames, isKotahiSettingsFormData } from '@shared/utils'
import HeroSection from '@/components/sections/hero-section'
import { SafeHtml } from '../../components/ui/safe-html'

export default function PublicationsAdmin() {
  const [isFetchingPublications, setIsFetchingPublications] = useState(false)
  const [isEditingHeroSection, setEditingHeroSection] = useState(false)
  const [heroSectionFormData, setHeroSectionFormData] = useState({
    name: 'team',
    title: '',
    description: '',
  })

  const queryClient = useQueryClient()
  const trpc = useTRPC()
  const { id: groupId, slug: groupSlug } = useGroup()
  const { toast } = useToast()

  const { data: publications, isLoading: isLoadingPublications } = useQuery(
    trpc.publications.queryOptions({ groupId }),
  )

  const { data: settings, isLoading: isSettingsQueryLoading } = useQuery(
    trpc.settingsByPurpose.queryOptions({ groupId, purpose: 'kotahi' }),
  )

  const { data: heroSectionData, isLoading: heroSectionLoading } = useQuery(
    trpc.heroSectionByName.queryOptions({ groupId, name: 'publications' }),
  )

  // The list, and any single publication, cached under the publication
  // procedures.
  const invalidatePublications = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: trpc.publications.pathKey() }),
      queryClient.invalidateQueries({ queryKey: trpc.publication.pathKey() }),
      queryClient.invalidateQueries({
        queryKey: trpc.publicationAndReviews.pathKey(),
      }),
    ])

  const endpoint =
    settings && isKotahiSettingsFormData(settings.formData)
      ? settings.formData.endpoint
      : null

  const refreshPublications = useMutation(
    trpc.syncFromKotahi.mutationOptions({
      onSuccess: () => {
        invalidatePublications()
        toast({
          title: 'Publications refreshed',
          description: 'The publications have been refreshed successfully.',
        })
      },
      onError: error => {
        console.error('Error refreshing publications:', error)
        toast({
          title: 'Error',
          description: error.message || 'Failed to refresh publications',
          variant: 'destructive',
        })
      },
      onSettled: () => {
        setIsFetchingPublications(false)
      },
    }),
  )

  const updateHeroSection = useMutation(
    trpc.updateHeroSection.mutationOptions({
      onSuccess: () => {
        toast({
          title: 'Success',
          description: 'Page header updated successfully!',
        })
        queryClient.invalidateQueries({
          queryKey: trpc.heroSectionByName.queryKey({
            groupId,
            name: 'publications',
          }),
        })
        setEditingHeroSection(false)
      },
      onError: (error: any) => {
        toast({
          title: 'Error',
          description: error.message || 'Failed to update page description.',
          variant: 'destructive',
        })
      },
    }),
  )

  useEffect(() => {
    if (heroSectionData) {
      setHeroSectionFormData(heroSectionData)
    }
  }, [heroSectionData])

  const handleEditHeroDescription = (e: React.FormEvent) => {
    e.preventDefault()

    if (!heroSectionFormData.title || !heroSectionFormData.description) {
      toast({
        title: 'Validation Error',
        description: 'Please fill in all required fields.',
        variant: 'destructive',
      })

      return
    }

    const { description, title } = heroSectionFormData
    updateHeroSection.mutate({
      id: heroSectionData!.id,
      data: { description, title },
    })
  }

  const handleHeroSectionChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target
    setHeroSectionFormData(prev => ({
      ...prev,
      [name]: value,
    }))
  }

  const handleRefreshPublications = async () => {
    setIsFetchingPublications(true)

    refreshPublications.mutate({ groupId })
  }

  return (
    <div className="container space-y-6">
      <div className="container pb-4">
        <HeroSection
          description={heroSectionFormData.description}
          loading={heroSectionLoading}
          title={heroSectionFormData.title}
        />
        <Button onClick={() => setEditingHeroSection(true)}>
          <Pencil className="mr-2 h-4 w-4" />
          Edit Page Header
        </Button>
      </div>
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Publications</h1>

        <div className="space-x-2">
          <Button
            variant="outline"
            //   size="sm"
            onClick={handleRefreshPublications}
            disabled={isFetchingPublications || !endpoint}
          >
            {isFetchingPublications ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Loading Publications...
              </>
            ) : (
              <>
                <RefreshCw className="mr-2 h-4 w-4" />
                Refresh Publications
              </>
            )}
          </Button>
        </div>
      </div>
      <div>
        <p className="text-muted-foreground mt-1">
          Editorial decisions and publishing are handled in Kotahi.
        </p>
      </div>

      {isLoadingPublications ? (
        <div className="space-y-4">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : (
        <div>
          <>
            {!isSettingsQueryLoading && !endpoint && (
              <div className="bg-warning/10 border border-warning/30 text-warning p-4 rounded mb-4">
                <div className="flex items-center">
                  <AlertCircle className="h-5 w-5 mr-2 shrink-0" />
                  <p>
                    Please configure your GraphQL endpoint in the{' '}
                    <span className="font-semibold">GraphQL API</span> tab
                    first.
                  </p>
                </div>
              </div>
            )}
          </>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Authors</TableHead>
                  <TableHead>Year</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {publications &&
                  publications.map(publication => (
                    <TableRow key={publication.id}>
                      <TableCell className="font-medium">
                        <a
                          className="group inline-flex items-center gap-1.5 text-link hover:underline"
                          href={`/${groupSlug}/publications/${publication.kotahiShortId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <SafeHtml html={publication.title} />
                          <ExternalLink
                            aria-hidden="true"
                            className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-link"
                          />
                          <span className="sr-only">(opens in a new tab)</span>
                        </a>
                      </TableCell>
                      <TableCell>
                        {formatAuthorNames(publication.authors)}
                      </TableCell>
                      <TableCell>{publication.year}</TableCell>
                    </TableRow>
                  ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {/* Edit Publication Dialog */}
      <Dialog
        open={isEditingHeroSection}
        onOpenChange={open => {
          setEditingHeroSection(open)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Page Header</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEditHeroDescription}>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="title">Title *</Label>
                <Input
                  id="title"
                  name="title"
                  value={heroSectionFormData.title}
                  onChange={handleHeroSectionChange}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description *</Label>
                <Input
                  id="description"
                  name="description"
                  value={heroSectionFormData.description}
                  onChange={handleHeroSectionChange}
                  required
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="submit" disabled={updateHeroSection.isPending}>
                {updateHeroSection.isPending
                  ? 'Updating...'
                  : 'Update Page Header'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
