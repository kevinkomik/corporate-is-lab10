/** Заранее загружает код ленивой страницы, чтобы переход был мгновенным. */
export function prefetchPage(loader: () => Promise<unknown>) {
  return () => void loader().catch(() => {})
}

export const prefetchLoginPage = prefetchPage(() => import('../auth/LoginPage'))
export const prefetchRegisterPage = prefetchPage(() => import('../auth/RegisterPage'))
export const prefetchCheckoutPage = prefetchPage(() => import('../orders/CheckoutPage'))
