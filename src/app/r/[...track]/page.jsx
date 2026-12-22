import ReceiptLanding from "../../../../components/receipt/ReceiptLanding";
import { parseReceiptPath } from "../../../../utilities/appLinks";

// Printed on receipts: never listed in search results.
export const metadata = {
  title: "Your Just Dry Cleans order",
  description: "Open your Just Dry Cleans order from its receipt.",
  robots: { index: false, follow: false },
};

export default async function Page({ params }) {
  const { track } = await params;
  const parts = (track || []).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p; // a broken %-escape: kept as is, so it is not an order number
    }
  });
  return <ReceiptLanding receipt={parseReceiptPath(parts)} />;
}
