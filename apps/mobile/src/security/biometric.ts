// Phase 0 stub with the exact C2 signatures (Track C implements in C2).
export async function biometricAvailable(): Promise<boolean> {
  return false;
}
export async function authenticateBiometric(prompt: string): Promise<boolean> {
  void prompt;
  throw new Error('NOT_IMPLEMENTED (C2)');
}
export async function getBiometricEnabled(): Promise<boolean> {
  return false;
}
export async function setBiometricEnabled(on: boolean): Promise<void> {
  void on;
  throw new Error('NOT_IMPLEMENTED (C2)');
}
