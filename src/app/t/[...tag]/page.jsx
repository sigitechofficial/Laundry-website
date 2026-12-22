import BagTagLanding from "../../../../components/bagtag/BagTagLanding";
import { parseBagTagPath } from "../../../../utilities/appLinks";

// Printed on laundry bags: never listed in search results.
export const metadata = {
  title: "Just Dry Cleans bag tag",
  description: "This tag belongs to a Just Dry Cleans laundry bag.",
  robots: { index: false, follow: false },
};

export default async function Page({ params }) {
  const { tag } = await params;
  const parts = (tag || []).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return "";
    }
  });
  return <BagTagLanding tag={parseBagTagPath(parts)} />;
}
