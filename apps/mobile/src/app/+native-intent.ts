// The native share extension opens the existing Vault. Files are not
// imported until the traveler chooses a trip and confirms.
export function redirectSystemPath({path}: {path:string; initial:boolean}) {
  try { if(new URL(path).hostname==='expo-sharing')return '/vault'; }
  catch{/* ordinary relative route */}
  return path;
}
