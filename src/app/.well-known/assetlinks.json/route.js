import { assetLinks } from "../../../../utilities/appLinks";

// Android App Links: lets the customer app open https://www.justdrycleans.com/invite/... links.
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(assetLinks()), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
