import { TicketsView } from "../../../../components/support/TicketsView";

export const metadata = {
  title: "My tickets | Just Dry Cleans",
  robots: { index: false },
};

export default function Page() {
  return <TicketsView />;
}
