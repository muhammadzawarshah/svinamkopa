/** Keep an intentional selection; otherwise open a usable inbox first. */
export function chooseMailbox<T extends { id: string; configured: boolean }>(mailboxes: T[], current = ''): string {
  return mailboxes.find(mailbox => mailbox.id === current)?.id
    || mailboxes.find(mailbox => mailbox.configured)?.id
    || mailboxes[0]?.id
    || '';
}
