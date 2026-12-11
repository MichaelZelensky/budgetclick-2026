const SITE_ORIGIN = 'https://budgetclick.com'
const UTM_SOURCE = 'pwa'
const UTM_MEDIUM = 'app'

export function siteLink(path: string, content: string, campaign?: string): string {
  const url = new URL(path, SITE_ORIGIN)
  if (url.origin !== SITE_ORIGIN) {
    return url.toString()
  }
  url.searchParams.set('utm_source', UTM_SOURCE)
  url.searchParams.set('utm_medium', UTM_MEDIUM)
  url.searchParams.set('utm_content', content)
  if (campaign) {
    url.searchParams.set('utm_campaign', campaign)
  }
  return url.toString()
}