import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { allowRate, requestIp } from "@/lib/rate-limit";

type NominatimHit = {
  display_name?: string;
  lat?: string;
  lon?: string;
  boundingbox?: string[];
  address?: {
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    country?: string;
  };
};

function placeLabel(hit: NominatimHit) {
  const city = hit.address?.city || hit.address?.town || hit.address?.village;
  const parts = [city, hit.address?.state, hit.address?.country].filter(Boolean);
  const label = (parts.length >= 2 ? parts.join(", ") : hit.display_name || "").trim();
  return label.slice(0, 120);
}

export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  if (!allowRate(`places:${session.user.id}:${requestIp(request)}`, 30, 60_000)) {
    return NextResponse.json({ error: "Too many location searches" }, { status: 429 });
  }

  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2) {
    return NextResponse.json({ places: [] });
  }

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "6");
  url.searchParams.set("accept-language", "en");
  url.searchParams.set("q", query.slice(0, 80));

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "Accept-Language": "en",
        "User-Agent": "FirstRoundAI/1.0 (hiring desk location search)",
      },
      cache: "no-store",
    });
    if (!response.ok) {
      return NextResponse.json({ places: [] });
    }
    const rows = (await response.json()) as NominatimHit[];
    const places = rows
      .map((hit) => {
        const lat = Number(hit.lat);
        const lon = Number(hit.lon);
        const box = hit.boundingbox ?? [];
        const label = placeLabel(hit);
        if (!label || !Number.isFinite(lat) || !Number.isFinite(lon) || box.length < 4) return null;
        return {
          label,
          lat,
          lon,
          south: box[0],
          north: box[1],
          west: box[2],
          east: box[3],
        };
      })
      .filter((place) => place !== null);
    return NextResponse.json({ places });
  } catch {
    return NextResponse.json({ places: [] });
  }
}
