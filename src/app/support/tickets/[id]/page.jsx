import { TicketView } from "../../../../../components/support/TicketsView";

export const metadata = {
  title: "Your ticket | Just Dry Cleans",
  robots: { index: false },
};

export default async function Page({ params }) {
  const { id } = await params;
  return <TicketView id={id} />;
}
