export function playerUrl(path) {
  if (typeof window==="undefined") return path;
  const practice=location.pathname==="/ensayo" || new URLSearchParams(location.search).get("practice")==="1";
  if (!practice) return path;
  const url=new URL(path,location.origin);
  url.searchParams.set("practice","1");
  return url.pathname+url.search+url.hash;
}

export function isPractice(request) {
  return request.url && new URL(request.url).searchParams.get("practice")==="1";
}
