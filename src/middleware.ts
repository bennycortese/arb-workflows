import { clerkMiddleware } from '@clerk/nextjs/server';

export default clerkMiddleware(async auth => {
  await auth.protect();
});

/**
 * Only signed-in areas run through Clerk. Public pages, robots.txt and the sitemap
 * must stay out: Clerk redirects cookieless visitors to its own domain, which sends
 * search engine crawlers into a redirect loop so no page can be indexed.
 *
 * The API routes excluded below are public on purpose. Every other API route also
 * checks the user itself.
 */
export const config = {
  matcher: [
    '/dashboard/:path*',
    '/workflow/:path*',
    '/api/((?!markets/list|markets/search|markets/history|stripe/webhook|telegram/webhook|poll-all).*)',
  ],
};
