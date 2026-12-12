// Phase 0 stub with the exact C2 signatures (Track C implements in C2).
export async function hasPin(): Promise<boolean> {
  return false;
}
export async function setPin(pin: string): Promise<void> {
  void pin;
  throw new Error('NOT_IMPLEMENTED (C2)');
}
export async function getPinLength(): Promise<number | null> {
  return null;
}
export async function verifyPin(pin: string): Promise<{ ok: boolean; attemptsLeft: number; lockedForMs: number }> {
  void pin;
  throw new Error('NOT_IMPLEMENTED (C2)');
}
export async function changePin(oldPin: string, newPin: string): Promise<boolean> {
  void oldPin;
  void newPin;
  throw new Error('NOT_IMPLEMENTED (C2)');
}
