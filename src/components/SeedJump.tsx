"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { parseSeed, seedPath } from "@/lib/seed";

/** "Go to a seed" → /s/<n>. */
export function SeedJump() {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="home-seed-form"
      onSubmit={(e) => {
        e.preventDefault();
        const seed = parseSeed(value.trim());
        if (seed === null) {
          setError("Type a whole number from 1 to 999999.");
          return;
        }
        setError("");
        router.push(seedPath(seed));
      }}
    >
      <label className="label" htmlFor={id}>Go to a seed</label>
      <div className="home-seed-row">
        <input
          id={id}
          className="input mono"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          placeholder="Any seed, 1 to 999999"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-e` : undefined}
        />
        <button type="submit" className="btn">Go</button>
      </div>
      {error && <p className="form-error" id={`${id}-e`} role="alert">{error}</p>}
    </form>
  );
}
