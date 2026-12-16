import type {MetadataRoute} from "next"

// Let crawlers read the noindex response headers on private routes.
export default function robots(): MetadataRoute.Robots {
  if (process.env.VERCEL_ENV !== "production" || process.env.VERCEL_GIT_COMMIT_REF !== "main") {
    return {rules:{userAgent:"*",disallow:"/"}}
  }
  return {
    rules:{userAgent:"*",allow:"/"},
    sitemap:"https://www.kinsesogroups.co.uk/sitemap.xml"
  }
}
