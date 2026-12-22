import { appleAppSiteAssociation } from "../../../../utilities/appLinks";

// iOS Universal Links: lets the customer app open https://www.justdrycleans.com/invite/... links.
// Served as JSON with no file extension and no redirect, as Apple requires.
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(appleAppSiteAssociation()), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
