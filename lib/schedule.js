export const MATCH_LABELS = ["Semifinal 1", "Semifinal 2", "Tercer lugar", "Final"];

export function timeErrors(times) {
  const valid = time => typeof time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  return MATCH_LABELS.map((label, index) => {
    const time = times[index];
    if (!valid(time)) return `Completa la hora de «${label}».`;
    const previous = times[index - 1];
    if (valid(previous) && time <= previous) {
      const reason = time === previous ? "repite la hora" : "está antes";
      return `«${label}» ${reason} de «${MATCH_LABELS[index - 1]}». Elige una hora posterior a las ${previous}.`;
    }
    return "";
  });
}
