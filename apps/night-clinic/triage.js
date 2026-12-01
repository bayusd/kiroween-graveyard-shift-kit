// Transparent triage rules for Night Clinic.
// Kept dependency-free so the rules can be unit- and property-tested in Node
// and reviewed by clinicians without reading UI code.

export const FLAGS = [
  { id: "breathing", label: "Struggling to breathe / lips blue", weight: 5, critical: true },
  { id: "unconscious", label: "Unconscious, fainting, or seizure", weight: 5, critical: true },
  { id: "bleeding", label: "Heavy bleeding that will not stop", weight: 5, critical: true },
  { id: "chest", label: "Chest pain or pressure", weight: 4 },
  { id: "infant", label: "Baby under 3 months with fever", weight: 4 },
  { id: "pregnancy", label: "Pregnancy with pain or bleeding", weight: 4 },
  { id: "dehydration", label: "Signs of dehydration (no urine, very weak)", weight: 3 },
  { id: "pain", label: "Severe pain (cannot rest)", weight: 3 },
  { id: "fever-high", label: "High fever above 39.5°C", weight: 2 },
  { id: "wound", label: "Wound likely needing stitches", weight: 2 },
  { id: "vomiting", label: "Repeated vomiting", weight: 2 },
];

const FLAG_BY_ID = new Map(FLAGS.map((f) => [f.id, f]));

/**
 * Compute queue priority from red-flag ids.
 * Any critical flag forces P1. Otherwise: score ≥5 → P1, 2–4 → P2, else P3.
 * Unknown flag ids are ignored (defensive against stale sync packets).
 */
export function computePriority(flagIds) {
  const flags = (flagIds ?? []).map((id) => FLAG_BY_ID.get(id)).filter(Boolean);
  const critical = flags.filter((f) => f.critical);
  const score = flags.reduce((sum, f) => sum + f.weight, 0);
  if (critical.length) {
    return { priority: "P1", score, why: `Critical red flag: ${critical.map((f) => f.label).join("; ")}` };
  }
  if (score >= 5) return { priority: "P1", score, why: `Combined red-flag score ${score} (≥5)` };
  if (score >= 2) return { priority: "P2", score, why: `Red-flag score ${score} (2–4): seen soon` };
  return {
    priority: "P3",
    score,
    why: score === 0 ? "No red flags: routine queue" : `Red-flag score ${score}: routine queue`,
  };
}
