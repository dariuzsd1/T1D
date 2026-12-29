import { RefillHelp } from '@/components/inventory/RefillHelp'

/** Steps for when insurance rejects a refill. `?supply=<id>` ties it to one
 *  supply; without it the page gives the general version. */
export default async function RefillHelpPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const { supply } = await searchParams
  const supplyId = typeof supply === 'string' ? supply : undefined
  // Keyed so moving between supplies reloads that supply's own checked steps.
  return <RefillHelp key={supplyId ?? 'general'} supplyId={supplyId} />
}
