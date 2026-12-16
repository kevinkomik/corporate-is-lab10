import { z } from 'zod'

// Без этой настройки Zod 4 проверяет, можно ли компилировать схемы через new Function.
// CSP стенда (без 'unsafe-eval') это запрещает, и в консоли появляется ошибка
z.config({ jitless: true })

export { z }
