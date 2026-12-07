import Link from "next/link";
import { PrayerForm } from "@/components/PrayerForm";

export default function RequestPage() {
  return (
    <>
      <Link href="/prayer">← Prayer lists</Link>
      <section className="card account-panel stack">
        <h1>Submit a prayer request</h1>
        <p>
          Only club administrators see this request. They review requests for the weekly prayer
          list.
        </p>
        <PrayerForm />
      </section>
    </>
  );
}
