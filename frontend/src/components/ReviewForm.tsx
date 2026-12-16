import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useForm, useWatch } from 'react-hook-form'
import { api, toApiError } from '../api/client'
import { z } from '../lib/zod'
import StarRating from './StarRating'

const schema = z.object({
  rating: z.number().min(1, 'Поставьте оценку').max(5),
  text: z.string().trim().min(5, 'Напишите хотя бы несколько слов'),
})
type ReviewForm = z.infer<typeof schema>

export default function ReviewForm({ slug }: { slug: string }) {
  const queryClient = useQueryClient()
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReviewForm>({
    resolver: zodResolver(schema),
    defaultValues: { rating: 0, text: '' },
  })
  const rating = useWatch({ control, name: 'rating' })

  async function onSubmit(values: ReviewForm) {
    const { error, response } = await api.POST('/api/catalog/products/{slug}/reviews/', {
      params: { path: { slug } },
      body: values,
    })
    if (error) {
      // Сервер отвечает списком: ["Вы уже оставили отзыв на этот товар."] —
      // toApiError склеивает его в одно сообщение, показываем над формой
      setError('root', { message: toApiError(response, error).message })
      return
    }
    reset({ rating: 0, text: '' })
    await queryClient.invalidateQueries({ queryKey: ['products', 'detail', slug, 'reviews'] })
    await queryClient.invalidateQueries({ queryKey: ['products', 'detail', slug] })
  }

  return (
    <form className="form" onSubmit={handleSubmit(onSubmit)} noValidate>
      <h3>Оставить отзыв</h3>
      <StarRating value={rating} onChange={(value) => setValue('rating', value)} />
      {errors.rating && <p className="error">{errors.rating.message}</p>}
      <label>
        Отзыв
        <textarea rows={3} {...register('text')} />
      </label>
      {errors.text && <p className="error">{errors.text.message}</p>}
      {errors.root && (
        <p className="error" role="alert">
          {errors.root.message}
        </p>
      )}
      <button type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Отправка…' : 'Отправить отзыв'}
      </button>
    </form>
  )
}
