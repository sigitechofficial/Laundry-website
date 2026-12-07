import { Suspense } from "react";
import PageShell from "../../../components/ds/PageShell";
import SupportView from "../../../components/support/SupportView";

export const metadata = {
  title: "Report a problem | Just Dry Cleans",
  description: "Something not right with your order? Report it to Just Dry Cleans and follow our replies.",
};

// SupportView reads ?bookingId= (useSearchParams), which needs a Suspense boundary.
export default function Page() {
  return (
    <Suspense fallback={<PageShell header="solid" clientOnly />}>
      <SupportView />
    </Suspense>
  );
}
