"use client";

import { useState } from "react";
import { nearestCity } from "@/lib/constants/city-centres";
import { shortCityLabel } from "@/lib/constants/cities";

/**
 * Asks the browser for the visitor's position, picks the nearest service city and submits the form.
 * Only runs when tapped. The position stays in the browser: only the city name goes in the address.
 */
export function LocationButton({ selectId, compact }: { selectId: string; compact?: boolean }) {
  const [message, setMessage] = useState("");

  function locate(button: HTMLButtonElement) {
    if (!("geolocation" in navigator)) {
      setMessage("Your browser can't share a location. Please pick your city.");
      return;
    }
    setMessage("Finding your city…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const city = nearestCity(coords.latitude, coords.longitude);
        if (!city) {
          setMessage("You seem to be outside the area we serve. Please pick a city.");
          return;
        }
        setMessage(`Showing kitchens for ${shortCityLabel(city)}.`);
        const select = document.getElementById(selectId) as HTMLSelectElement | null;
        if (select) {
          select.value = city;
          select.form?.requestSubmit();
        } else {
          button.form?.requestSubmit();
        }
      },
      () => setMessage("We couldn't get your location. Please pick your city."),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={(e) => locate(e.currentTarget)}
        className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-line px-3 font-semibold whitespace-nowrap hover:border-ink sm:px-4"
      >
        <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 text-brand">
          <path d="M18 2 2 9l7 2 2 7z" fill="currentColor" />
        </svg>
        <span className={compact ? "sr-only sm:not-sr-only" : undefined}>Use my location</span>
      </button>
      <p aria-live="polite" className="col-span-full text-sm text-muted empty:hidden">
        {message}
      </p>
    </>
  );
}
