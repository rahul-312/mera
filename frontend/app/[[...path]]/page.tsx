import Shop from "../Shop";
export const dynamic = "force-dynamic";
export default async function Page({
  params,
}: {
  params: Promise<{ path?: string[] }>;
}) {
  const route = (await params).path?.join("/") || "";
  const res = await fetch(
    (process.env.API_URL || "http://127.0.0.1:8000") + "/api/catalog/",
    { cache: "no-store" },
  );
  if (!res.ok) throw Error("Catalogue unavailable");
  return <Shop initial={route} catalog={await res.json()} />;
}
