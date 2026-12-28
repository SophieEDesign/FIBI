export type BoardCreditFields = {
  author_name?: string | null
  public_credit_label?: string | null
  public_credit_handle?: string | null
  public_credit_approved?: boolean | null
}

/**
 * Public credit line for a published board.
 * Approved credit is shown as-is (e.g. "Curated by FIBI"). Otherwise keep "By {author}".
 */
export function boardCreditLine(board: BoardCreditFields): string {
  if (board.public_credit_approved === true) {
    const label = board.public_credit_label?.trim()
    if (label) {
      const handle = board.public_credit_handle?.trim()
      return handle ? `${label} · ${handle}` : label
    }
  }
  return `By ${board.author_name?.trim() || 'Traveller'}`
}
