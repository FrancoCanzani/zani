import { useForm } from "@tanstack/react-form"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { toast } from "sonner"
import { z } from "zod"

import { Button } from "@components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@components/ui/field"
import { Input } from "@components/ui/input"

import { authClient } from "@lib/auth/client"
import { sessionQueryOptions } from "@lib/auth/session"
import { fieldErrors } from "@lib/utils"

const nameSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(80),
})

export function CompleteNamePage() {
  const router = useRouter()
  const queryClient = useQueryClient()

  const form = useForm({
    defaultValues: {
      name: "",
    },
    validators: {
      onSubmit: nameSchema,
    },
    onSubmit: async ({ value }) => {
      const { error: updateError } = await authClient.updateUser({
        name: value.name.trim(),
      })
      if (updateError) {
        toast.error(updateError.message ?? "Could not save your name.")
        return
      }
      queryClient.removeQueries({ queryKey: sessionQueryOptions.queryKey })
      await router.invalidate()
    },
  })

  return (
    <main className="mx-auto flex min-h-svh w-full max-w-sm flex-col justify-center px-6 py-16">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">Your profile</p>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            void authClient.signOut({
              fetchOptions: {
                onSuccess: async () => {
                  queryClient.clear()
                  await router.invalidate()
                  await router.navigate({ to: "/sign-in" })
                },
              },
            })
          }}
        >
          Sign out
        </Button>
      </div>
      <h1 className="mt-4 text-4xl font-medium tracking-tight">
        What’s your name?
      </h1>
      <p className="mt-2 text-base leading-relaxed text-muted-foreground">
        This is the name on your account.
      </p>

      <form
        className="mt-8"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <FieldGroup>
          <form.Field name="name">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0}>
                <FieldLabel htmlFor={field.name}>Your name</FieldLabel>
                <Input
                  className="h-10 text-[16px] sm:text-base"
                  id={field.name}
                  name={field.name}
                  autoComplete="name"
                  autoFocus
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  placeholder="Alex Rivera"
                />
                <FieldError errors={fieldErrors(field.state.meta.errors)} />
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Saving…" : "Continue"}
              </Button>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </main>
  )
}
