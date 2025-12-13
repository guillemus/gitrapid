import { QueryClient } from '@tanstack/react-query'
import { createTRPCClient, httpLink } from '@trpc/client'

// Using httpLink instead of httpBatchLink because GitHub API has high latency variance.
// Batching would cause fast requests to be blocked by slow ones in the same batch.
import { createTRPCOptionsProxy } from '@trpc/tanstack-react-query'
import type { AppRouter } from './router'

export const trpcClient = createTRPCClient<AppRouter>({
    links: [httpLink({ url: `/api/trpc` })],
})

export const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient: new QueryClient(),
})
