import { getCurrentDistrict } from "@/lib/districtServer";
import { getFooterSettings } from "@/lib/footer";

export default async function Footer() {
  const district = await getCurrentDistrict();
  const footer = await getFooterSettings(district.key);
  return (
    <footer className="mt-10 border-t border-black/10 bg-white">
      <div className="mx-auto max-w-site px-4 py-6 text-sm">
        <p className="mb-3">
          <a
            href="/calendar/submit"
            className="underline"
          >
            Submit an Event
          </a>{" "}
          | <a href="/news-archive">News Archive</a> | <a href="mailto:hello@krtrlocal.tv">Contact</a> | <a href="/about">About Us</a> |{" "}
          <a href="/termsprivacy">Terms of Use</a> |{" "}
          <a href="/advertise">Advertise with KRTR Local</a>
        </p>
        <p>
          {footer.legal_name} - {footer.address_line} - {footer.phone}
        </p>
      </div>
    </footer>
  );
}
