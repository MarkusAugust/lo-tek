/** `lotek.css` and `lotek.js` as the package this documentation is built with has them, for the demos. */
import type { APIRoute } from "astro"
import css from "../../../../interfaces/dist/lotek.css?raw"
import js from "../../../../interfaces/dist/lotek.js?raw"

const FILES = {
  css: { type: "text/css", code: css },
  // The map is not beside it here.
  js: {
    type: "text/javascript",
    code: js.replace(/\n\/\/# sourceMappingURL=.*/, ""),
  },
}

export const getStaticPaths = () =>
  Object.keys(FILES).map((type) => ({ params: { type } }))

export const GET: APIRoute = ({ params }) => {
  const { type, code } = FILES[params.type as keyof typeof FILES]
  return new Response(code, {
    headers: { "content-type": `${type}; charset=utf-8` },
  })
}
