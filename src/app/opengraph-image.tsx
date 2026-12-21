import { ImageResponse } from "next/og";
import { site } from "@/lib/site";
import { Tiers } from "@/components/brand/og-tiers";

export const alt = `${site.name}: ${site.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 60,
        padding: 80,
        background: "#fff8ec",
        color: "#1f1b16",
      }}
    >
      <div style={{ width: 260, height: 260, display: "flex" }}>
        <Tiers scale={9} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ fontSize: 88, fontWeight: 800 }}>{site.name}</div>
        <div style={{ fontSize: 40, marginTop: 16, color: "#5c5248" }}>{site.tagline}</div>
        <div style={{ fontSize: 30, marginTop: 28, color: "#8a4b08" }}>
          Vancouver · Surrey · Burnaby · Fraser Valley
        </div>
      </div>
    </div>,
    size,
  );
}
