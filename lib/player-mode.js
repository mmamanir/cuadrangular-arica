// Old tabs must never apply rehearsal actions to the official tournament.
export function retiredMode(request) {
  const params = new URL(request.url).searchParams;
  return params.getAll("mode").some(mode => mode !== "official") ||
    params.getAll("practice").some(value => value !== "0");
}
