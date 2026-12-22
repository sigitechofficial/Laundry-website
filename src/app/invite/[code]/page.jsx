import InviteLanding from "../../../../components/invite/InviteLanding";

// Shared in chats: a clear preview, and not listed in search results.
export const metadata = {
  title: "You're invited to Just Dry Cleans",
  description: "Get money off your first dry cleaning and laundry order. Collected from your door and delivered back.",
  robots: { index: false, follow: false },
  openGraph: {
    title: "You're invited to Just Dry Cleans",
    description: "Get money off your first dry cleaning and laundry order. Collected from your door and delivered back.",
    siteName: "Just Dry Cleans",
    type: "website",
  },
};

export default async function Page({ params }) {
  const { code } = await params;
  let raw = code || "";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // Broken %-escape: use it as it is (the code check then says it does not work).
  }
  return <InviteLanding rawCode={raw} />;
}
