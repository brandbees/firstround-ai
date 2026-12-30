"use client";

import { useEffect, useId, useState } from "react";
import { Input } from "@/components/ui/input";

export type PlacePick = {
  label: string;
  lat: number;
  lon: number;
  south: string;
  north: string;
  west: string;
  east: string;
};

export function LocationSearch({
  value,
  place,
  disabled,
  onChange,
}: {
  value: string;
  place: PlacePick | null;
  disabled?: boolean;
  onChange: (value: string, place: PlacePick | null) => void;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<PlacePick[]>([]);

  useEffect(() => {
    const query = value.trim();
    if (disabled || query.length < 2 || (place && place.label === value)) {
      setHits([]);
      return;
    }
    const timer = window.setTimeout(() => {
      void fetch(`/api/places?q=${encodeURIComponent(query)}`)
        .then((response) => response.json())
        .then((body: { places?: PlacePick[] }) => {
          setHits(Array.isArray(body.places) ? body.places : []);
          setOpen(true);
        })
        .catch(() => setHits([]));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [disabled, place, value]);

  const mapSrc = place
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(`${place.west},${place.south},${place.east},${place.north}`)}&layer=mapnik&marker=${place.lat}%2C${place.lon}`
    : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Input
          value={value}
          disabled={disabled}
          maxLength={120}
          placeholder="Search a city or country"
          autoComplete="off"
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={open && hits.length > 0}
          onChange={(event) => {
            onChange(event.target.value, null);
            setOpen(true);
          }}
          onFocus={() => {
            if (hits.length > 0) setOpen(true);
          }}
        />
        {open && hits.length > 0 ? (
          <ul
            id={listId}
            role="listbox"
            className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-border bg-surface py-1 shadow-[0_8px_20px_rgba(26,25,22,0.08)]"
          >
            {hits.map((hit) => (
              <li key={`${hit.label}-${hit.lat}-${hit.lon}`} role="option">
                <button
                  type="button"
                  className="flex min-h-10 w-full cursor-pointer items-center px-3 py-2 text-left text-[16px] leading-6 text-text hover:bg-bg"
                  onClick={() => {
                    onChange(hit.label, hit);
                    setHits([]);
                    setOpen(false);
                  }}
                >
                  {hit.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {mapSrc ? (
        <div className="overflow-hidden rounded-lg border border-border">
          <iframe title={`Map of ${place?.label ?? "location"}`} src={mapSrc} className="h-44 w-full border-0" />
          <p className="border-t border-border px-3 py-2 text-[14px] leading-5 text-secondary">
            Map data from OpenStreetMap
          </p>
        </div>
      ) : null}
    </div>
  );
}
