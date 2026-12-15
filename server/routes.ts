import type { Express, Request, Response } from 'express'
import { createServer, type Server } from 'http'
import { upload, handleUploadErrors, saveUploadedImage } from './upload'
import { serveUploads, UPLOADS_URL_PATH } from './file-storage'
import { requireAuth } from './middleware'
import { z } from 'zod'
import { storage } from './storage'
import { scheduleSyncFromKotahi } from './kotahi-sync'

const kotahiSyncInput = z.object({ groupId: z.uuid() })

// Everything else is served by tRPC (see appRouter.ts). File uploads stay REST
// because they are multipart, and stored files are plain downloads.
export async function registerRoutes(app: Express): Promise<Server> {
  // Uploaded and synced files, streamed from S3 (see file-storage.ts)
  app.use(UPLOADS_URL_PATH, serveUploads)

  // File upload endpoint
  app.post(
    '/api/upload',
    requireAuth,
    upload.single('image'),
    handleUploadErrors,
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res
            .status(400)
            .json({ error: true, message: 'No file uploaded' })
        }

        const fileUrl = await saveUploadedImage(req.file)

        res.json({
          success: true,
          fileUrl,
          originalname: req.file.originalname,
          mimetype: req.file.mimetype,
          size: req.file.size,
        })
      } catch (error) {
        console.error('Error handling file upload:', error)
        res
          .status(500)
          .json({ error: true, message: 'Server error during file upload' })
      }
    },
  )

  // Kotahi calls this when a group publishes or unpublishes a manuscript, so
  // the CMS fetches the group's published manuscripts again. The call carries
  // no data and isn't authenticated: at most it brings a sync forward, and
  // calls made while one is waiting share it (see scheduleSyncFromKotahi).
  app.post('/api/kotahi/sync', async (req: Request, res: Response) => {
    const body = kotahiSyncInput.safeParse(req.body)

    if (!body.success) {
      return res.status(400).json({ message: 'groupId must be a UUID' })
    }

    const groups = await storage.getGroupsByKotahiGroupId(body.data.groupId)

    if (!groups.length) {
      return res.status(404).json({ message: 'Kotahi group not found in CMS' })
    }

    groups.forEach(group => scheduleSyncFromKotahi(group.id))

    res.sendStatus(202)
  })

  // Unknown API paths get a 404 rather than falling through to the SPA's HTML.
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ message: 'Not found' })
  })

  const httpServer = createServer(app)
  return httpServer
}
