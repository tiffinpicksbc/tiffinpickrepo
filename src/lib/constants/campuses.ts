// Post-secondary campuses in Metro Vancouver and the Fraser Valley.
// `city` lets the admin dashboard match campus demand to vendor delivery areas.

export const CAMPUSES = [
  { value: "ubc_vancouver", label: "UBC Vancouver", city: "Vancouver" },
  { value: "sfu_burnaby", label: "SFU Burnaby", city: "Burnaby" },
  { value: "sfu_surrey", label: "SFU Surrey", city: "Surrey" },
  { value: "sfu_vancouver", label: "SFU Vancouver (Harbour Centre)", city: "Vancouver" },
  { value: "bcit_burnaby", label: "BCIT Burnaby", city: "Burnaby" },
  { value: "langara", label: "Langara College", city: "Vancouver" },
  { value: "vcc", label: "Vancouver Community College", city: "Vancouver" },
  { value: "emily_carr", label: "Emily Carr University", city: "Vancouver" },
  { value: "ucw", label: "University Canada West", city: "Vancouver" },
  { value: "fdu_vancouver", label: "Fairleigh Dickinson University Vancouver", city: "Vancouver" },
  { value: "columbia_college", label: "Columbia College", city: "Vancouver" },
  { value: "alexander_college", label: "Alexander College", city: "Burnaby" },
  { value: "capilano", label: "Capilano University", city: "North Vancouver" },
  { value: "douglas_new_west", label: "Douglas College New Westminster", city: "New Westminster" },
  { value: "douglas_coquitlam", label: "Douglas College Coquitlam", city: "Coquitlam" },
  { value: "coquitlam_college", label: "Coquitlam College", city: "Coquitlam" },
  { value: "kpu_surrey", label: "KPU Surrey", city: "Surrey" },
  { value: "kpu_cloverdale", label: "KPU Cloverdale", city: "Surrey" },
  { value: "kpu_richmond", label: "KPU Richmond", city: "Richmond" },
  { value: "kpu_langley", label: "KPU Langley", city: "Langley" },
  { value: "twu_langley", label: "Trinity Western University", city: "Langley" },
  { value: "ufv_abbotsford", label: "UFV Abbotsford", city: "Abbotsford" },
  { value: "ufv_chilliwack", label: "UFV Chilliwack", city: "Chilliwack" },
  { value: "other", label: "Other / not a student", city: null },
] as const;

export type Campus = (typeof CAMPUSES)[number]["value"];
