import { ImageResponse } from "next/og";
import { Tiers } from "@/components/brand/og-tiers";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(<Tiers scale={5} />, size);
}
