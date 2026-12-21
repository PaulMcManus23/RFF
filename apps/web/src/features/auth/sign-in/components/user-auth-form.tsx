import { useState } from 'react'
import { z } from 'zod'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from '@tanstack/react-router'
import { Loader2, LogIn } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { authProvider } from '@/lib/auth'
import type { Coach } from '@/lib/rff/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { PasswordInput } from '@/components/password-input'

const formSchema = z.object({
  coachId: z.string().min(1, 'Pick your name.'),
  pin: z.string().regex(/^\d{4,8}$/, 'Your PIN is 4 to 8 digits.'),
})

type Props = React.HTMLAttributes<HTMLFormElement> & {
  coaches: Coach[]
  redirectTo?: string
}

export function UserAuthForm({ className, coaches, redirectTo, ...props }: Props) {
  const [isLoading, setIsLoading] = useState(false)
  const navigate = useNavigate()
  const signIn = useAuthStore((s) => s.signIn)

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { coachId: '', pin: '' },
  })

  async function onSubmit(data: z.infer<typeof formSchema>) {
    setIsLoading(true)
    const coach = coaches.find((c) => c.id === data.coachId)!
    try {
      const session = await authProvider.signIn({
        kind: 'pin',
        coachId: coach.id,
        coachName: coach.name,
        pin: data.pin,
      })
      if (!session) throw new Error('That PIN did not match.')
      signIn(session)
      toast.success(`G'day ${coach.name}`)
      navigate({ to: redirectTo || '/', replace: true })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Sign-in failed.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Form {...form}>
      <form
        onSubmit={form.handleSubmit(onSubmit)}
        className={cn('grid gap-4', className)}
        {...props}
      >
        <FormField
          control={form.control}
          name='coachId'
          render={({ field }) => (
            <FormItem>
              <FormLabel>Coach</FormLabel>
              <Select onValueChange={field.onChange} defaultValue={field.value}>
                <FormControl>
                  <SelectTrigger id='coach' className='w-full'>
                    <SelectValue placeholder='Who are you?' />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {coaches.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name='pin'
          render={({ field }) => (
            <FormItem>
              <FormLabel>PIN</FormLabel>
              <FormControl>
                <PasswordInput
                  id='pin'
                  inputMode='numeric'
                  autoComplete='current-password'
                  placeholder='••••'
                  {...field}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button className='mt-1' disabled={isLoading}>
          {isLoading ? <Loader2 className='animate-spin' /> : <LogIn />}
          Sign in
        </Button>
      </form>
    </Form>
  )
}
