import { toast } from 'sonner'

/**
 * Copies text to paste elsewhere (the league's chat), and says whether it worked. The clipboard
 * needs a secure page (the site is https) and, on some phones, a tap: call it from a click.
 */
export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(done)
  } catch {
    toast.error("Couldn't copy. Your browser may not allow it here.")
  }
}
