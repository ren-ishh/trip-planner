import { getMeta, setMeta } from '../storage/sqlite';

// Local browser profile only: never in URL, remote backup, analytics or shared documents.
// Unlike native SecureStore this is not an OS-protected keychain; warn before creating links.
export const readGroupSecret = getMeta;
export const storeGroupSecret = setMeta;
export async function removeGroupSecret(key: string): Promise<void> {
  await setMeta(key, '');
}
