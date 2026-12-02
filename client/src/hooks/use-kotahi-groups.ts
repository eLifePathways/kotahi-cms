import { useCallback } from 'react'
import { useTRPCClient } from '@/utils/trpc'

/**
 * Lists a Kotahi instance's groups through the server, so the request never
 * carries the CMS admin token. Throws when the endpoint can't be reached or
 * returns no groups.
 */
export const useFetchKotahiGroups = () => {
  const trpcClient = useTRPCClient()

  return useCallback(
    (endpoint: string, apiKey?: string | null) =>
      trpcClient.kotahiGroups.mutate({ endpoint, apiKey }),
    [trpcClient],
  )
}
