import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { readCspNonce } from "./lib/server/http-security";
import { routeTree } from "./routeTree.gen";

const getNonce = createIsomorphicFn()
  .server(() =>
    import.meta.env.PROD && import.meta.env.VITE_ENABLE_AI === "true"
      ? readCspNonce(getRequest().headers)
      : undefined,
  )
  .client(() => undefined);

export const getRouter = () => {
  // One client per request: a module-level QueryClient leaks cached data between SSR requests.
  const queryClient = new QueryClient();
  const nonce = getNonce();

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    ...(nonce ? { ssr: { nonce } } : {}),
    // Lets Query own freshness; set caching defaults on the QueryClient, not the router.
    defaultPreloadStaleTime: 0,
  });

  return router;
};
