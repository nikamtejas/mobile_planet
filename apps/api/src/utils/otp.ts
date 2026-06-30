import { randomInt } from 'node:crypto';

/** Generate a numeric OTP of the given length using a CSPRNG. */
export function generateOtp(length: number): string {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += randomInt(0, 10).toString();
  }
  return code;
}
