export function GET() {
  return Response.json({ token: process.env.MAPILLARY_TOKEN ?? null });
}
