import type { City } from "@/lib/constants/cities";

// Post-secondary campuses in Metro Vancouver and the Fraser Valley.
// `city` is a value from CITIES, so campus demand can be matched to kitchen delivery areas.

export const CAMPUSES = [
  { value: "ubc_vancouver", label: "UBC Vancouver", city: "ubc_uel" },
  { value: "sfu_burnaby", label: "SFU Burnaby", city: "burnaby" },
  { value: "sfu_surrey", label: "SFU Surrey", city: "surrey" },
  { value: "sfu_vancouver", label: "SFU Vancouver (Harbour Centre)", city: "vancouver" },
  { value: "bcit_burnaby", label: "BCIT Burnaby", city: "burnaby" },
  { value: "langara", label: "Langara College", city: "vancouver" },
  { value: "vcc", label: "Vancouver Community College", city: "vancouver" },
  { value: "emily_carr", label: "Emily Carr University", city: "vancouver" },
  { value: "ucw", label: "University Canada West", city: "vancouver" },
  { value: "fdu_vancouver", label: "Fairleigh Dickinson University Vancouver", city: "vancouver" },
  { value: "columbia_college", label: "Columbia College", city: "vancouver" },
  { value: "alexander_college", label: "Alexander College", city: "burnaby" },
  { value: "capilano", label: "Capilano University", city: "north_vancouver_district" },
  { value: "douglas_new_west", label: "Douglas College New Westminster", city: "new_westminster" },
  { value: "douglas_coquitlam", label: "Douglas College Coquitlam", city: "coquitlam" },
  { value: "coquitlam_college", label: "Coquitlam College", city: "coquitlam" },
  { value: "kpu_surrey", label: "KPU Surrey", city: "surrey" },
  { value: "kpu_cloverdale", label: "KPU Cloverdale", city: "surrey" },
  { value: "kpu_richmond", label: "KPU Richmond", city: "richmond" },
  { value: "kpu_langley", label: "KPU Langley", city: "langley_city" },
  { value: "twu_langley", label: "Trinity Western University", city: "langley_township" },
  { value: "ufv_abbotsford", label: "UFV Abbotsford", city: "abbotsford" },
  { value: "ufv_chilliwack", label: "UFV Chilliwack", city: "chilliwack" },
  { value: "other", label: "Other campus", city: null },
] as const satisfies readonly { value: string; label: string; city: City | null }[];

export type Campus = (typeof CAMPUSES)[number]["value"];
