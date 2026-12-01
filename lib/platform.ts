/** URL situs platform (domain utama). Tanpa ROOT_DOMAIN -> path relatif. */
export function platformUrl(path = "/"): string {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase();
  return root ? `https://${root}${path}` : path;
}
