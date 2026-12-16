const ACCESS_KEY = 'shop-access'
const REFRESH_KEY = 'shop-refresh'

// Токены в localStorage — компромисс учебного проекта: внедрённый на страницу чужой
// скрипт (XSS) их прочитает. В промышленных системах refresh хранят в cookie HttpOnly.
export const tokens = {
  access: () => localStorage.getItem(ACCESS_KEY),
  refresh: () => localStorage.getItem(REFRESH_KEY),
  save({ access, refresh }: { access: string; refresh?: string }) {
    localStorage.setItem(ACCESS_KEY, access)
    if (refresh) localStorage.setItem(REFRESH_KEY, refresh)
  },
  clear() {
    localStorage.removeItem(ACCESS_KEY)
    localStorage.removeItem(REFRESH_KEY)
  },
}
