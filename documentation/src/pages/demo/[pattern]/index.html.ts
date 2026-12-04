/** The demo on a pattern page: the file the page shows, as a page of its own. */
import type { APIRoute } from "astro"
import { demoPage, patterns } from "../../../patterns/pattern"

export const getStaticPaths = () =>
  patterns.map((pattern) => ({ params: { pattern } }))

export const GET: APIRoute = ({ params }) =>
  new Response(demoPage(params.pattern as string), {
    headers: { "content-type": "text/html; charset=utf-8" },
  })
